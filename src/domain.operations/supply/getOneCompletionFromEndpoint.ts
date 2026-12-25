import { MalfunctionError } from 'helpful-errors';
import { type IsoDuration, toMilliseconds } from 'iso-time';
import OpenAI from 'openai';

import { performance } from 'node:perf_hooks';
import {
  HostFaultError,
  type HostFaultTransport,
} from '../../domain.objects/HostFaultError';
import type { ObservedCall } from '../../domain.objects/ObservedCall';
import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { asChatCompletionFromChunks } from './asChatCompletionFromChunks';
import { asChunkOutputChars } from './asChunkOutputChars';
import { asDeadline } from './asDeadline';
import { asSilentForMs } from './asSilentForMs';
import type { asStreamClocks } from './asStreamClocks';
import { asStreamFault } from './asStreamFault';
import { asStreamProgressNext } from './asStreamProgressNext';
import { asStreamWaitMs } from './asStreamWaitMs';
import type { SupplyFilters } from './asSupplyFilters';
import { getOneChatStreamOpened } from './getOneChatStreamOpened';
import {
  getOneStreamClockVerdict,
  type StreamProgress,
} from './getOneStreamClockVerdict';
import { isBodyCutError } from './isBodyCutError';

type ChatStream = AsyncIterable<OpenAI.ChatCompletionChunk> & {
  controller: AbortController;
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
const isFailedMidStream = (input: {
  error: unknown;
  iterator: AsyncIterator<OpenAI.ChatCompletionChunk> | null;
}): boolean =>
  input.iterator !== null &&
  input.error instanceof OpenAI.APIError &&
  input.error.status === undefined;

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

  // open the stream on this one tag; a rejection settles into a value
  const open: Promise<ReadSettled> = getOneChatStreamOpened(
    {
      request: input.request,
      filters: input.filters,
      tag: input.endpoint.tag,
      bound: input.bound,
      signal: abort.signal,
    },
    context,
  ).then(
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

  /**
   * .what = the observed figures of this call, as of now
   * .why = a serve and each fault report what the stream showed up to their moment
   */
  const asObservedNow = (): ObservedCall =>
    asObservedCall({
      progress: state.progress,
      totalMs: asNowMs(),
      widestGapMs: state.widestGapMs,
    });

  /**
   * .what = the next chunk read of the opened stream, settled into a value
   * .why = each read races the clocks; a rejection becomes a value, so the loop branches flat
   */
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

  /**
   * .what = the host fault this hop raises, with what was observed up to it
   * .why = the walk reads the fault to step past and the observed figures to mark the host
   */
  const asFault = (cause: {
    fault: HostFaultTransport;
    silentForMs: number | null;
  }): HostFaultError =>
    new HostFaultError({
      fault: cause.fault,
      tags: [input.endpoint.tag],
      bound: input.bound,
      observed: asObservedNow(),
      silentFor:
        cause.silentForMs === null
          ? null
          : { milliseconds: Math.round(cause.silentForMs) },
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
    state.pending = state.pending ?? asNextRead();
    const deadline = asDeadline({
      waitMs: asStreamWaitMs({ isFired, verdict, nowMs, boundMs }),
    });
    const settled = await Promise.race([
      state.pending,
      deadline.promise,
    ]).finally(deadline.clear);

    // no read landed: a fired clock, or the bound, cancels the call
    if (settled === 'deadline' && isFired) {
      abort.abort();
      throw asFault({
        fault: asStreamFault({ verdict, isBoundHit }),
        silentForMs: asSilentForMs({
          verdict,
          isBoundHit,
          nowMs,
          progress: state.progress,
        }),
      });
    }
    if (settled === 'deadline') continue;
    state.pending = null;

    // the stream opened: read its chunks next
    if (settled.kind === 'opened') {
      state.iterator = settled.stream[Symbol.asyncIterator]();
      continue;
    }

    // an error inside a stream that had begun ends the reply as failed
    if (
      settled.kind === 'error' &&
      isFailedMidStream({ error: settled.error, iterator: state.iterator })
    ) {
      state.failedMidStream = true;
      break;
    }

    // any other error: abort the stream so no socket stays open; a transport fault
    // is named, the rest rethrows for `asHostFault`
    if (settled.kind === 'error') {
      abort.abort();
      const fault = asTransportFault({ error: settled.error });
      if (fault) throw asFault({ fault, silentForMs: null });
      throw settled.error;
    }
    if (settled.result.done) break;

    // keep the chunk; a chunk with output moves the clocks
    chunks.push(settled.result.value);
    const chars = asChunkOutputChars({ chunk: settled.result.value });
    if (chars === 0) continue;
    const next = asStreamProgressNext({
      progress: state.progress,
      outputChars: state.outputChars,
      widestGapMs: state.widestGapMs,
      chunkAtMs: asNowMs(),
      chars,
    });
    state.progress = next.progress;
    state.outputChars = next.outputChars;
    state.widestGapMs = next.widestGapMs;
  }

  return {
    response: asChatCompletionFromChunks({
      chunks,
      failedMidStream: state.failedMidStream,
    }),
    observed: asObservedNow(),
  };
};
