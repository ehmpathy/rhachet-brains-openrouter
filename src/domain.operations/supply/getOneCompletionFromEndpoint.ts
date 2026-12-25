import { MalfunctionError } from 'helpful-errors';
import { type IsoDuration, sumDurations, toMilliseconds } from 'iso-time';
import OpenAI from 'openai';

import { performance } from 'node:perf_hooks';
import {
  HostFaultError,
  type HostFaultTransport,
} from '../../domain.objects/HostFaultError';
import type { ObservedCall } from '../../domain.objects/ObservedCall';
import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import {
  asChatCompletionFromChunks,
  asChunkOutputChars,
} from './asChatCompletionFromChunks';
import { asProviderPreference } from './asProviderPreference';
import type { asStreamClocks } from './asStreamClocks';
import type { SupplyFilters } from './asSupplyFilters';
import {
  getOneStreamClockVerdict,
  type StreamProgress,
} from './getOneStreamClockVerdict';
import { isBodyCutError } from './isBodyCutError';
import { SDK_TIMEOUT_MARGIN } from './SDK_TIMEOUT_MARGIN';

type ChatStream = AsyncIterable<OpenAI.ChatCompletionChunk> & {
  controller: AbortController;
};

/**
 * .what = how many characters make one token, on average
 * .why = the clocks count output by characters; a chunk is no token (R3)
 */
const CHARS_PER_TOKEN = 4;

/**
 * .what = a promise that resolves after a wait
 * .why = the stream races its next read against the next clock deadline
 */
const asDeadline = (input: {
  waitMs: number;
}): { promise: Promise<'deadline'>; clear: () => void } => {
  const ref: { timer: ReturnType<typeof setTimeout> | null } = { timer: null };
  const promise = new Promise<'deadline'>((resolve) => {
    ref.timer = setTimeout(
      () => resolve('deadline'),
      Math.max(0, input.waitMs),
    );
  });
  return {
    promise,
    clear: () => {
      if (ref.timer) clearTimeout(ref.timer);
    },
  };
};

/**
 * .what = the observed figures of a call, from its progress at a moment
 * .why = a served call and a cancelled call report the same shape
 */
const asObservedCall = (input: {
  progress: StreamProgress;
  totalMs: number;
  widestGapMs: number;
}): ObservedCall => {
  const { progress } = input;
  const streamMs =
    progress.firstTokenMs !== null && progress.lastChunkMs !== null
      ? progress.lastChunkMs - progress.firstTokenMs
      : 0;
  return {
    total: { milliseconds: Math.round(input.totalMs) },
    firstToken:
      progress.firstTokenMs === null
        ? null
        : { milliseconds: Math.round(progress.firstTokenMs) },
    speedTps:
      streamMs > 0
        ? Math.round((progress.outputTokensEst / (streamMs / 1000)) * 10) / 10
        : null,
    widestGap: { milliseconds: Math.round(input.widestGapMs) },
    outputTokensEst: Math.round(progress.outputTokensEst),
  };
};

/**
 * .what = one read the stream waits on, settled into a shape the loop reads
 * .why = the open of the stream and each chunk are both raced against the clocks;
 *        a rejection becomes a value, so the loop branches flat
 */
type ReadSettled =
  | { kind: 'opened'; stream: ChatStream }
  | { kind: 'chunk'; result: IteratorResult<OpenAI.ChatCompletionChunk> }
  | { kind: 'error'; error: unknown };

/**
 * .what = the transport fault an error raised mid-call names, if any
 * .why = a body cut short and the sdk's own timer are host faults the walk steps
 *        past; an http error at the open (429, 404, a 5xx) rethrows for `asHostFault`
 */
const asTransportFault = (input: {
  error: unknown;
}): HostFaultTransport | null => {
  if (isBodyCutError({ error: input.error })) return 'body-cut';
  if (input.error instanceof OpenAI.APIConnectionTimeoutError) return 'stalled';
  return null;
};

/**
 * .what = whether an error is an error event inside a stream that had begun
 * .why = openrouter sends a mid-stream failure as an event under HTTP 200, with
 *        no status; it is a reply that ended in error, so `isReplyFailed` reads it
 */
const isFailedMidStream = (input: { error: unknown }): boolean =>
  input.error instanceof OpenAI.APIError && input.error.status === undefined;

/**
 * .what = one streamed completion that admits one endpoint, with no fallback,
 *         held to the per-hop bound and to the live guard's three clocks
 * .why = the floor walk's one i/o hop. a host that never starts (latent), crawls,
 *        or goes silent (stalled) is cancelled here, and the walk moves on (F17);
 *        the bound ends a dead host, body included
 *
 * .note = a cancel, a cut body, or a stall raises a `HostFaultError`, with what was
 *         observed up to it; the walk steps past it
 * .note = the latent clock races the open too: openrouter sends no headers until
 *         the host answers, so a silent host never opens the stream
 * .note = no sdk retries: a throttled host would wait out `retry-after` twice before
 *         the walk could try the next host (F25)
 * .note = the request type is the openai sdk's own type name
 */
export const getOneCompletionFromEndpoint = async (
  input: {
    request: OpenAI.ChatCompletionCreateParamsNonStreaming;
    filters: SupplyFilters;
    endpoint: OpenRouterEndpoint;
    clocks: ReturnType<typeof asStreamClocks>;
    bound: IsoDuration;
  },
  context: { openai: OpenAI },
): Promise<{ response: OpenAI.ChatCompletion; observed: ObservedCall }> => {
  const startedAtMs = performance.now();
  const asNowMs = (): number => performance.now() - startedAtMs;
  const boundMs = toMilliseconds(input.bound);
  const abort = new AbortController();

  // open the stream, with usage in its last chunk; one tag, no fallback
  const open: Promise<ReadSettled> = context.openai.chat.completions
    .create(
      {
        ...input.request,
        stream: true,
        stream_options: { include_usage: true },
        // .note = `provider` is openrouter's field, absent from the openai sdk's type
        ...{
          provider: asProviderPreference({
            filters: input.filters,
            only: [input.endpoint.tag],
            fallbackWithinOnly: false, // one tag per hop: the walk owns the next step
          }),
        },
      },
      {
        maxRetries: 0, // the walk is the retry (F25)
        signal: abort.signal,
        timeout: toMilliseconds(sumDurations(input.bound, SDK_TIMEOUT_MARGIN)),
      },
    )
    .then(
      (stream): ReadSettled => ({ kind: 'opened', stream }),
      (error: unknown): ReadSettled => ({ kind: 'error', error }),
    );

  // read until the stream ends, or a clock or the bound fires
  // .note = deliberate mutation: `state` and `chunks` are the stream's own scratch, local here
  const chunks: OpenAI.ChatCompletionChunk[] = [];
  const state: {
    iterator: AsyncIterator<OpenAI.ChatCompletionChunk> | null;
    pending: Promise<ReadSettled> | null;
    progress: StreamProgress;
    outputChars: number;
    widestGapMs: number;
    failedMidStream: boolean;
  } = {
    iterator: null,
    pending: open,
    progress: { firstTokenMs: null, lastChunkMs: null, outputTokensEst: 0 },
    outputChars: 0,
    widestGapMs: 0,
    failedMidStream: false,
  };
  const asObservedNow = (): ObservedCall =>
    asObservedCall({
      progress: state.progress,
      totalMs: asNowMs(),
      widestGapMs: state.widestGapMs,
    });
  const asNextRead = (): Promise<ReadSettled> => {
    if (!state.iterator)
      throw new MalfunctionError('a chunk was read before the stream opened', {
        tag: input.endpoint.tag,
      });
    return state.iterator.next().then(
      (result): ReadSettled => ({ kind: 'chunk', result }),
      (error: unknown): ReadSettled => ({ kind: 'error', error }),
    );
  };
  const asFault = (fault: HostFaultTransport, silentForMs: number | null) =>
    new HostFaultError({
      fault,
      tags: [input.endpoint.tag],
      bound: input.bound,
      observed: asObservedNow(),
      silentFor:
        silentForMs === null ? null : { milliseconds: Math.round(silentForMs) },
    });

  for (;;) {
    // read the clocks and the bound as of now
    const nowMs = asNowMs();
    const verdict = getOneStreamClockVerdict({
      clocks: input.clocks,
      progress: state.progress,
      nowMs,
    });
    const isBoundHit = nowMs >= boundMs;
    const isFired = verdict.fire !== null || isBoundHit;

    // race the read in flight against the next deadline; a read is kept across a
    // deadline, since a generator queues each `next` it is asked for
    // .note = a fired clock waits 0ms: a read that already settled still wins the
    //         race, so a reply that landed is never misread as a cancel
    state.pending = state.pending ?? asNextRead();
    const deadline = asDeadline({
      waitMs: isFired
        ? 0
        : Math.min(verdict.waitMs ?? boundMs - nowMs, boundMs - nowMs),
    });
    const settled = await Promise.race([
      state.pending,
      deadline.promise,
    ]).finally(deadline.clear);

    // no read landed: a fired clock, or the bound, cancels the call
    if (settled === 'deadline' && isFired) {
      abort.abort();
      const silentForMs =
        verdict.fire === 'stalled' && !isBoundHit
          ? nowMs - (state.progress.lastChunkMs ?? nowMs)
          : null;
      throw asFault(
        isBoundHit ? 'stalled' : (verdict.fire ?? 'stalled'),
        silentForMs,
      );
    }
    if (settled === 'deadline') continue;
    state.pending = null;

    // the stream opened: read its chunks next
    if (settled.kind === 'opened') {
      state.iterator = settled.stream[Symbol.asyncIterator]();
      continue;
    }

    // an error: a failure mid-stream ends the reply; a transport fault is named
    if (settled.kind === 'error') {
      if (state.iterator && isFailedMidStream({ error: settled.error })) {
        state.failedMidStream = true;
        break;
      }
      const fault = asTransportFault({ error: settled.error });
      if (fault) throw asFault(fault, null);
      throw settled.error;
    }
    if (settled.result.done) break;

    // keep the chunk; a chunk with output moves the clocks
    chunks.push(settled.result.value);
    const chars = asChunkOutputChars({ chunk: settled.result.value });
    if (chars === 0) continue;
    const chunkAtMs = asNowMs();
    if (state.progress.lastChunkMs !== null)
      state.widestGapMs = Math.max(
        state.widestGapMs,
        chunkAtMs - state.progress.lastChunkMs,
      );
    state.outputChars += chars;
    state.progress = {
      firstTokenMs: state.progress.firstTokenMs ?? chunkAtMs,
      lastChunkMs: chunkAtMs,
      outputTokensEst: state.outputChars / CHARS_PER_TOKEN,
    };
  }

  return {
    response: asChatCompletionFromChunks({
      chunks,
      failedMidStream: state.failedMidStream,
    }),
    observed: asObservedNow(),
  };
};
