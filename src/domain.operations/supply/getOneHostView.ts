import { getDuration, type IsoTimeStamp, toMilliseconds } from 'iso-time';

import type { HostCallMark } from '../../domain.objects/HostCallMark';

/**
 * .what = the window the record skip counts bad calls in, and the half-life the rank decays by
 * .why = half the 30-min window openrouter reports on (F21, F25)
 */
const HOST_RECORD_WINDOW = { minutes: 15 } as const;

/**
 * .what = how far back the observed speeds reach, and how many the view keeps
 * .why = the `speed.pN` words read a host's recent calls, matched to openrouter's
 *        30-min window; the newest 30 suffice for a 10th percentile (F24)
 */
const HOST_SPEEDS_WINDOW = { minutes: 30 } as const;
const HOST_SPEEDS_MAX = 30;

/**
 * .what = how long ago a mark was made, in ms
 * .why = the window and the decay both read a mark's age
 */
const asMarkAgeMs = (input: { at: IsoTimeStamp; asOf: IsoTimeStamp }): number =>
  toMilliseconds(
    getDuration({ of: { range: { since: input.at, until: input.asOf } } }),
  );

/**
 * .what = what this process's own calls say about one host, as of a moment
 * .why = the record skip reads `badWithinWindow`; the rank reads the decayed
 *        counts; `speed.pN` reads `speedsTps` (F21, F24, F25)
 *
 * .note = `badWithinWindow` is a plain count in a 15-min window, never a decayed
 *         sum: two marks a minute apart decay to 1.96 and would never reach 2
 */
export const getOneHostView = (input: {
  marks: HostCallMark[];
  asOf: IsoTimeStamp;
}): {
  badWithinWindow: number;
  badDecayed: number;
  goodDecayed: number;
  speedsTps: number[];
} => {
  const windowMs = toMilliseconds(HOST_RECORD_WINDOW);
  const speedsWindowMs = toMilliseconds(HOST_SPEEDS_WINDOW);
  const aged = input.marks.map((mark) => ({
    mark,
    ageMs: Math.max(0, asMarkAgeMs({ at: mark.at, asOf: input.asOf })),
  }));

  // each mark weighs half as much per half-life of age
  const asWeight = (ageMs: number): number => 0.5 ** (ageMs / windowMs);
  const badDecayed = aged
    .filter((a) => a.mark.bad)
    .reduce((sum, a) => sum + asWeight(a.ageMs), 0);
  const goodDecayed = aged
    .filter((a) => !a.mark.bad)
    .reduce((sum, a) => sum + asWeight(a.ageMs), 0);

  // the skip counts bad marks inside the window, plainly
  const badWithinWindow = aged.filter(
    (a) => a.mark.bad && a.ageMs < windowMs,
  ).length;

  // the newest served speeds inside the speeds window
  const speedsTps = aged
    .filter((a) => a.ageMs < speedsWindowMs && a.mark.speedTps !== null)
    .sort((a, b) => a.ageMs - b.ageMs)
    .slice(0, HOST_SPEEDS_MAX)
    .map((a) => a.mark.speedTps)
    .filter((tps): tps is number => tps !== null);

  return { badWithinWindow, badDecayed, goodDecayed, speedsTps };
};
