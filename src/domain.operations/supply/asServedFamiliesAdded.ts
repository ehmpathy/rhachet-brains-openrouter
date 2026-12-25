import { type IsoDuration, type IsoTimeStamp, subDuration } from 'iso-time';

import { asServedFamilies } from './asServedFamilies';
import { isIsoTimeStampBefore } from './isIsoTimeStampBefore';

/**
 * .what = how many families a host's served record holds at most
 * .why = the record is one file per host, so its size must not grow with the
 *        number of distinct prompts; the newest families are the warm ones
 */
const SERVED_FAMILIES_MAX = 64;

/**
 * .what = the order of two serves, newest first
 * .why = the cap keeps the newest; a sort by serve time, latest at the head
 */
const asNewestFirstOrder = (input: {
  a: IsoTimeStamp;
  b: IsoTimeStamp;
}): number => {
  if (isIsoTimeStampBefore({ stamp: input.b, than: input.a })) return -1;
  if (isIsoTimeStampBefore({ stamp: input.a, than: input.b })) return 1;
  return 0;
};

/**
 * .what = a host's served record, with one family's serve recorded at `at`, older serves pruned, and the newest kept
 * .why = the reduce the compare-and-set applies: pure, so a lost race may apply
 *        it again. one bounded record per host replaces one file per family
 *
 * .note = a family keeps its EARLIEST serve within the window. a later serve
 *         must not overwrite it: a fan sibling sent after the first serve and
 *         landed after a later one would read a serve newer than its own send,
 *         and be judged cold. once the earliest ages out, `at` takes its place.
 *         the error this leaves is toward cold, which only drops a miss count
 */
export const asServedFamiliesAdded = (input: {
  prior: string | undefined;
  family: string;
  at: IsoTimeStamp;
  window: IsoDuration;
}): string => {
  // keep this family's earliest live serve, else record this one; drop each serve older than the window
  const since = subDuration(input.at, input.window);
  const prior = asServedFamilies({ cached: input.prior });
  const servedAtPrior = prior[input.family];
  const servedAt =
    servedAtPrior &&
    !isIsoTimeStampBefore({ stamp: servedAtPrior, than: since })
      ? servedAtPrior
      : input.at;
  const families = Object.entries({
    ...prior,
    [input.family]: servedAt,
  }).filter(
    ([, servedAt]) => !isIsoTimeStampBefore({ stamp: servedAt, than: since }),
  );

  // keep the newest, up to the cap
  const newest = [...families]
    .sort(([, a], [, b]) => asNewestFirstOrder({ a, b }))
    .slice(0, SERVED_FAMILIES_MAX);
  return JSON.stringify({ families: Object.fromEntries(newest) });
};
