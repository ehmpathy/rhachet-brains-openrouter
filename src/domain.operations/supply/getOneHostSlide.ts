import type { HostFigureRead } from './daoHostFigures';

/**
 * .what = how far under its 30-min high a host's reported p50 must sit to slide
 * .why = healthy hosts moved ±3% per refresh and never past ±7% over 30 min; the
 *        two dips measured slid −13% in one refresh and −20% over 25 min (F26)
 */
const SLIDE_FRACTION = 0.1;

/**
 * .what = whether a host's reported p50 throughput has slid under its recent high
 * .why = a dip the whole fleet sees shows as a slide 5–10 min after it starts,
 *        and both dips measured lasted 20+ min, so a slide now predicts the next 20
 *
 * .note = the reads are those this process made; a fresh process with one read
 *         sees no slide
 */
export const getOneHostSlide = (input: {
  reads: HostFigureRead[];
  throughputTpsNow: number | null;
}): { highTps: number; nowTps: number; dropFraction: number } | null => {
  if (input.throughputTpsNow === null || input.reads.length === 0) return null;
  const highTps = Math.max(
    input.throughputTpsNow,
    ...input.reads.map((read) => read.throughputTps),
  );
  if (highTps <= 0) return null;
  const dropFraction = (highTps - input.throughputTpsNow) / highTps;
  if (dropFraction < SLIDE_FRACTION) return null;
  return { highTps, nowTps: input.throughputTpsNow, dropFraction };
};
