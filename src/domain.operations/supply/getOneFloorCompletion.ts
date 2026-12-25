import { ConstraintError, MalfunctionError } from 'helpful-errors';
import { type IsoDuration, now, sleep, toMilliseconds } from 'iso-time';
import type OpenAI from 'openai';

import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import { isHostFaultCancel } from '../../domain.objects/HostFault';
import { HostFaultError } from '../../domain.objects/HostFaultError';
import type { ObservedCall } from '../../domain.objects/ObservedCall';
import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { asHostCallMark } from './asHostCallMark';
import { asHostFault } from './asHostFault';
import { asObservedPhrase } from './asObservedPhrase';
import { asRetryAfter } from './asRetryAfter';
import { asSpeedFloorTps } from './asSpeedFloorTps';
import type { asStreamClocks } from './asStreamClocks';
import type { SupplyFilters } from './asSupplyFilters';
import type { DaoHostRecord } from './daoHostRecord';
import { getOneCancelCount } from './getOneCancelCount';
import { getOneCompletionFromEndpoint } from './getOneCompletionFromEndpoint';
import { getOneFloorExhaustedError } from './getOneFloorExhaustedError';
import { getOneThrottleRetryQueue } from './getOneThrottleRetryQueue';
import { RETRY_AFTER_DEFAULT } from './RETRY_AFTER_DEFAULT';
import type { SdkOpenRouterEndpoints } from './sdkOpenRouterEndpoints';
import { setHostFaultNoted } from './setHostFaultNoted';
import { THROTTLE_ATTEMPTS_MIN } from './THROTTLE_ATTEMPTS_MIN';

type ChatRequest = OpenAI.ChatCompletionCreateParamsNonStreaming; // .note = the openai sdk's own type name

/**
 * .what = the most cancelled hosts one floor walk sends to before it stops
 * .why = each cancel re-sends the whole prompt, the bulk of an agentic bill; one
 *        fallback is the price of one outage avoided, two would triple it. a
 *        second cancel signals trouble beyond one host, so the walk stops there
 *        and names the hosts it left untried (F22)
 */
const CANCELS_PER_WALK_MAX = 2;

/**
 * .what = the longest `retry-after` the walk will wait out
 * .why = a wait past this is the caller's to schedule, not a hidden stall
 */
const THROTTLE_WAIT_MAX = { seconds: 30 } as const;

/**
 * .what = one hop's outcome: the reply or the error, plus the host fault it shows
 * .why = the walk branches on one verdict (asHostFault), whichever way the call
 *        settled; this folds both ways into that one shape, with what was observed
 */
const getOneHopVerdict = async (input: {
  call: Promise<{ response: OpenAI.ChatCompletion; observed: ObservedCall }>;
  expectsJson: boolean;
}): Promise<
  | {
      response: OpenAI.ChatCompletion;
      error: null;
      fault: ReturnType<typeof asHostFault>;
      observed: ObservedCall;
    }
  | {
      response: null;
      error: unknown;
      fault: ReturnType<typeof asHostFault>;
      observed: ObservedCall | null;
    }
> =>
  input.call.then(
    ({ response, observed }) => ({
      response,
      error: null,
      fault: asHostFault({ response, expectsJson: input.expectsJson }),
      observed,
    }),
    (error: unknown) => ({
      response: null,
      error,
      fault: asHostFault({ error }),
      observed: error instanceof HostFaultError ? error.observed : null,
    }),
  );

/**
 * .what = one hop's line, as a link-check refusal shows it
 * .why = each cancelled hop names its outcome and what was observed
 */
const asAttemptLine = (input: { attempt: FloorAttempt }): string => {
  const { attempt } = input;
  const figures = attempt.observed
    ? ` · ${asObservedPhrase({ observed: attempt.observed })}`
    : '';
  return `  ${attempt.outcome.padEnd(9)} ${attempt.tag}${figures}`;
};

/**
 * .what = the error for a cancel the link check blamed on another layer than the host
 * .why = no supplier is blamed for the caller's own network, nor for openrouter's
 *        edge; the caller sees which layer failed (F23)
 */
const asLinkLayerError = (input: {
  model: string;
  attempts: FloorAttempt[];
  layer: 'openrouter' | 'caller-network';
}): ConstraintError | MalfunctionError => {
  const lines = input.attempts.map((attempt) => asAttemptLine({ attempt }));
  if (input.layer === 'caller-network')
    return new ConstraintError(
      [
        `the call to ${input.model} went silent, and neither openrouter nor a neutral host answered. the caller's own network is down. no supplier is blamed.`,
        '',
        ...lines,
        '',
        "fix: check this machine's network, then retry.",
      ].join('\n'),
      { model: input.model, attempts: input.attempts, layer: input.layer },
    );
  return new MalfunctionError(
    [
      `openrouter's api is unreachable while a neutral host answers. the fault is openrouter's, not the supplier's.`,
      '',
      ...lines,
      '',
      'fix: wait a few minutes and retry.',
    ].join('\n'),
    { model: input.model, attempts: input.attempts, layer: input.layer },
  );
};

/**
 * .what = the wait a throttle asks for: its `retry-after`, else the default
 * .why = openrouter may send a 429 with no `retry-after`; the walk then waits
 *        RETRY_AFTER_DEFAULT, never a hidden guess
 */
const asThrottleWait = (input: { retryAfter: string | null }): IsoDuration =>
  input.retryAfter === null
    ? RETRY_AFTER_DEFAULT
    : { seconds: Number(input.retryAfter) };

/**
 * .what = whether a walk that ran out of hosts may wait out a throttle and send again
 * .why = a 429 never bills; a walk whose every send was throttled, under 3 sends,
 *        waits openrouter's `retry-after` (≤ 30s) and sends again (F22)
 */
const isThrottleRetryOwed = (input: {
  attempts: FloorAttempt[];
  retryAfter: string | null;
}): boolean => {
  const allThrottled =
    input.attempts.length > 0 &&
    input.attempts.every((attempt) => attempt.outcome === 'throttled');
  const waitMs = toMilliseconds(asThrottleWait(input));
  return (
    allThrottled &&
    input.attempts.length < THROTTLE_ATTEMPTS_MIN &&
    Number.isFinite(waitMs) &&
    waitMs <= toMilliseconds(THROTTLE_WAIT_MAX)
  );
};

/**
 * .what = walks the qualified endpoints in queue order, one admitted alone per hop,
 *         each call streamed and held to the live guard's clocks
 * .why = `floor` must land on the first qualified endpoint that serves now; each host
 *        fault `asHostFault` names (throttle, refusal, a marked 400, 502/503/504, a
 *        failed reply, prose or 0 chars where json was owed, cut body, a cancel)
 *        steps to the next in queue order, never to a host openrouter picks
 *
 * .note = the queue order is the slug's: least expected cost first, or fastest first
 *         under `sort=throughput` (getAllQualifiedEndpoints)
 * .note = what each fault proves about the cache is `setHostFaultNoted`'s call
 * .note = a cancel runs the link check first: the caller's network → a
 *         ConstraintError; openrouter → a MalfunctionError; else the host is at
 *         fault, and the ask gets one fallback (F22, F23)
 * .note = every hop leaves a mark in this process's host record (F25), save a
 *         refusal and a cancel the link check blamed on another layer
 * .note = a reply cut at the output limit is no host fault, so it never steps:
 *         another host would spend the same thought again
 * .note = the walk marks its own serve in the host record; the caller only adds
 *         the served row to `attempts`
 */
export const getOneFloorCompletion = async (
  input: {
    model: string;
    request: ChatRequest;
    filters: SupplyFilters;
    expectsJson: boolean;
    clocks: ReturnType<typeof asStreamClocks>;
    queue: OpenRouterEndpoint[];
    qualified: OpenRouterEndpoint[]; // the whole ranked list, for a throttle retry
    attempts: FloorAttempt[];
    retryAfter: string | null; // the latest throttle's `retry-after`, seconds
    faultLast: Error | null; // the last step's own error, for the refusal; null when the last host threw none
    bound: IsoDuration; // each hop's bound, body included
  },
  context: {
    openai: OpenAI;
    sdkOpenRouterEndpoints: Pick<
      SdkOpenRouterEndpoints,
      'delForModel' | 'setJsonIgnoredTag'
    >;
    daoHostRecord: Pick<DaoHostRecord, 'set'>;
    getOneLinkVerdict: () => Promise<'host' | 'openrouter' | 'caller-network'>;
  },
): Promise<{
  response: OpenAI.ChatCompletion;
  admitted: OpenRouterEndpoint[]; // the one endpoint that served, admitted alone
  attempts: FloorAttempt[];
  observed: ObservedCall; // what the served call showed
}> => {
  // every qualified endpoint was tried and none served; a throttled walk may wait and send again
  const [endpoint, ...rest] = input.queue;
  if (!endpoint && isThrottleRetryOwed(input)) {
    await sleep(asThrottleWait(input));
    return getOneFloorCompletion(
      {
        ...input,
        queue: getOneThrottleRetryQueue(input),
      },
      context,
    );
  }
  if (!endpoint) throw getOneFloorExhaustedError({ ...input, untried: 0 });

  // a second cancel signals trouble beyond one host: stop, name the rest
  if (getOneCancelCount({ attempts: input.attempts }) >= CANCELS_PER_WALK_MAX)
    throw getOneFloorExhaustedError({ ...input, untried: input.queue.length });

  // admit this endpoint alone, with no fallback; read the host's verdict
  const hop = await getOneHopVerdict({
    call: getOneCompletionFromEndpoint(
      {
        request: input.request,
        filters: input.filters,
        endpoint,
        clocks: input.clocks,
        bound: input.bound,
      },
      context,
    ),
    expectsJson: input.expectsJson,
  });

  // each hop's mark is graded by what was observed, against the slug's speed floor
  const speedFloorTps = asSpeedFloorTps({ filters: input.filters });
  const at = now({ precision: 'milli.x10^-3' });

  // the host served: mark it, good or bad by what was observed
  const { fault } = hop;
  if (fault === null && hop.response !== null) {
    const markServed = asHostCallMark({
      attempt: { tag: endpoint.tag, outcome: 'served', observed: hop.observed },
      model: input.model,
      at,
      speedFloorTps,
    });
    if (markServed) context.daoHostRecord.set({ mark: markServed });
    return {
      response: hop.response,
      admitted: [endpoint],
      attempts: input.attempts,
      observed: hop.observed,
    };
  }

  // a failure the walk cannot step past is the caller's, untouched
  if (fault === null) throw hop.error;

  // a cancel: the link check names the layer before any host is blamed
  const attempt: FloorAttempt = {
    tag: endpoint.tag,
    outcome: fault.outcome,
    observed: hop.observed,
  };
  if (isHostFaultCancel(attempt)) {
    const layer = await context.getOneLinkVerdict();
    if (layer !== 'host')
      throw asLinkLayerError({
        model: input.model,
        attempts: [...input.attempts, attempt],
        layer,
      });
  }

  // the host faulted: note what the fault proves, mark it, then step to the next
  await setHostFaultNoted(
    { fault: fault.outcome, model: input.model, tag: endpoint.tag },
    context,
  );
  const markFault = asHostCallMark({
    attempt,
    model: input.model,
    at,
    speedFloorTps,
  });
  if (markFault) context.daoHostRecord.set({ mark: markFault });
  return getOneFloorCompletion(
    {
      ...input,
      queue: rest,
      attempts: [...input.attempts, attempt],
      retryAfter: asRetryAfter({ error: hop.error }) ?? input.retryAfter,
      faultLast: hop.error instanceof Error ? hop.error : null, // a reply fault threw no error; an earlier host's is not the last
    },
    context,
  );
};
