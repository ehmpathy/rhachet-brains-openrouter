import {
  addDuration,
  type IsoDuration,
  type IsoTimeStamp,
  subDuration,
} from 'iso-time';

import { asCacheEvidence } from './asCacheEvidence';
import { isCacheReadCountsFlagged } from './isCacheReadCountsFlagged';
import { isIsoTimeStampBefore } from './isIsoTimeStampBefore';

/**
 * .what = a host's flag end, after one reply
 * .why = a read is proof the host caches, so it clears the flag; two warm
 *        misses and no read set it from now; any other reply leaves it
 */
const asFlaggedUntil = (input: {
  outcome: 'miss' | 'read';
  counts: { misses: number; reads: number };
  flaggedUntilPrior: IsoTimeStamp | null;
  at: IsoTimeStamp;
  flagFor: IsoDuration;
}): IsoTimeStamp | null => {
  if (input.outcome === 'read') return null;
  if (isCacheReadCountsFlagged({ counts: input.counts }))
    return addDuration(input.at, input.flagFor);
  return input.flaggedUntilPrior;
};

/**
 * .what = a host's evidence record, with one read or one warm miss added at `at`
 * .why = the reduce the compare-and-set applies: pure, so a lost race may apply
 *        it again. one record, one write — the counts and the flag commit together
 *
 * .note = a read clears the flag; a warm miss flags at two with no read beside
 *         them. so the flag is a function of the evidence, never of the order
 *         or the interleave in which replies land
 * .note = counts older than the window, measured from the last reply counted,
 *         start over; the flag keeps its own end
 */
export const asCacheEvidenceAdded = (input: {
  prior: string | undefined;
  outcome: 'miss' | 'read';
  at: IsoTimeStamp;
  window: IsoDuration;
  flagFor: IsoDuration;
}): string => {
  // start the counts over where the window since the last reply has passed
  const prior = asCacheEvidence({ cached: input.prior });
  const isWindowPast =
    prior.lastAt === null ||
    isIsoTimeStampBefore({
      stamp: prior.lastAt,
      than: subDuration(input.at, input.window),
    });
  const base = isWindowPast ? { misses: 0, reads: 0 } : prior;

  // add this reply
  const counts = {
    misses: base.misses + (input.outcome === 'miss' ? 1 : 0),
    reads: base.reads + (input.outcome === 'read' ? 1 : 0),
  };

  // a read clears the flag; two warm misses and no read set it
  const flaggedUntil = asFlaggedUntil({
    outcome: input.outcome,
    counts,
    flaggedUntilPrior: prior.flaggedUntil,
    at: input.at,
    flagFor: input.flagFor,
  });
  return JSON.stringify({ ...counts, lastAt: input.at, flaggedUntil });
};
