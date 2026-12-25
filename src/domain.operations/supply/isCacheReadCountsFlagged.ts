/**
 * .what = how many warm misses, with no read beside them, flag a host
 * .why = one miss may be one replica of a host; two in 5 min, and no read, is the host (F4)
 */
const CACHE_MISS_FLAG_COUNT = 2;

/**
 * .what = do these counts flag the host
 * .why = two warm misses and no read in one window. a read anywhere in the
 *        window vetoes the flag, and a read after a flag clears it, so the flag
 *        follows the evidence, never the order it landed in
 */
export const isCacheReadCountsFlagged = (input: {
  counts: { misses: number; reads: number };
}): boolean =>
  input.counts.misses >= CACHE_MISS_FLAG_COUNT && input.counts.reads === 0;
