import { asCacheReadCounts } from './asCacheReadCounts';

/**
 * .what = a host's read-count entry, with one warm miss or one read added
 * .why = the reduce the compare-and-set applies: pure, so a lost race may apply it again
 */
export const asCacheReadCountsAdded = (input: {
  prior: string | undefined;
  outcome: 'miss' | 'read';
}): string => {
  const prior = asCacheReadCounts({ cached: input.prior });
  return JSON.stringify({
    misses: prior.misses + (input.outcome === 'miss' ? 1 : 0),
    reads: prior.reads + (input.outcome === 'read' ? 1 : 0),
  });
};
