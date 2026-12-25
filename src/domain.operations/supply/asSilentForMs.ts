import type { StreamProgress } from './getOneStreamClockVerdict';

/**
 * .what = how long a stalled stream went with no chunk, if the stall clock fired
 * .why = a mid-reply stall names its silence in the fault; a cancel by the bound,
 *        or by another clock, names none
 */
export const asSilentForMs = (input: {
  verdict: { fire: 'latent' | 'crawl' | 'stalled' | null };
  isBoundHit: boolean;
  nowMs: number;
  progress: StreamProgress;
}): number | null => {
  // only the stall clock, before the bound, names a silence
  if (input.verdict.fire !== 'stalled' || input.isBoundHit) return null;

  // the silence runs from the last chunk to now
  return input.nowMs - (input.progress.lastChunkMs ?? input.nowMs);
};
