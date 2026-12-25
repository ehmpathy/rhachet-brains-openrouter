import type { asStreamClocks } from './asStreamClocks';

type StreamClocks = ReturnType<typeof asStreamClocks>;

/**
 * .what = how a stream has gone so far, in ms since the call began
 * .why = the clocks judge from these alone; the communicator keeps them
 */
export type StreamProgress = {
  firstTokenMs: number | null;
  lastChunkMs: number | null;
  outputTokensEst: number;
};

/**
 * .what = the latent clock's verdict, before any first token
 * .why = before the first token only the latent clock runs; no latency bound, no clock
 */
const asLatentVerdict = (input: {
  latentMs: number | null;
  nowMs: number;
}): { fire: 'latent' | null; waitMs: number | null } => {
  if (input.latentMs === null) return { fire: null, waitMs: null };
  if (input.nowMs >= input.latentMs) return { fire: 'latent', waitMs: null };
  return { fire: null, waitMs: input.latentMs - input.nowMs };
};

/**
 * .what = whether a clock fires now, and if not, how long until one could
 * .why = the stream waits on the next chunk or the next deadline, whichever is
 *        first; a deadline passed is a cancel
 *
 * .note = latent: no first token by the latency bound plus read time (F18)
 * .note = stalled: no chunk for 15s after the first token (F20)
 * .note = crawl: after the probe window, observed speed under half the floor,
 *         only while output is under the 15% mark (F19)
 */
export const getOneStreamClockVerdict = (input: {
  clocks: StreamClocks;
  progress: StreamProgress;
  nowMs: number;
}): { fire: 'latent' | 'crawl' | 'stalled' | null; waitMs: number | null } => {
  const { clocks, progress, nowMs } = input;

  // before the first token, only the latent clock runs
  if (progress.firstTokenMs === null)
    return asLatentVerdict({ latentMs: clocks.latentMs, nowMs });

  // after it, the stall clock reads the time since the last chunk
  const stallAtMs =
    (progress.lastChunkMs ?? progress.firstTokenMs) + clocks.stallMs;
  if (nowMs >= stallAtMs) return { fire: 'stalled', waitMs: null };

  // the crawl clock judges once the probe window has run, while output is early
  const probeEndMs = progress.firstTokenMs + clocks.crawlProbeMs;
  const crawlOpen =
    clocks.crawlFloorTps !== null &&
    progress.outputTokensEst < clocks.crawlMarkTokens;
  const isCrawlJudged = crawlOpen && nowMs >= probeEndMs;
  const speedTps =
    progress.outputTokensEst / ((nowMs - progress.firstTokenMs) / 1000);
  if (isCrawlJudged && speedTps < (clocks.crawlFloorTps ?? 0))
    return { fire: 'crawl', waitMs: null };

  // wait for the next chunk, the stall deadline, or the probe's end
  const deadlines = [
    stallAtMs,
    ...(crawlOpen && nowMs < probeEndMs ? [probeEndMs] : []),
  ];
  return { fire: null, waitMs: Math.min(...deadlines) - nowMs };
};
