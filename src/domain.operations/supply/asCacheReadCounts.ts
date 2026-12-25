import { z } from 'zod';

/**
 * .what = the shape a host's read-count entry holds
 * .why = one schema, shared by the read and the add
 */
const SCHEMA_CACHE_READ_COUNTS = z.object({
  misses: z.number().int().min(0),
  reads: z.number().int().min(0),
});

/**
 * .what = the warm misses and the reads a host's entry holds; an absent, unreadable, or wrong-shape entry is zero of each
 * .why = a corrupt record never refuses an ask, nor flags a host. the store
 *        already reads non-json as absent (`asCachedJsonOrMiss`); this reads a
 *        json entry of a wrong shape as empty
 */
export const asCacheReadCounts = (input: {
  cached: string | undefined;
}): { misses: number; reads: number } => {
  if (input.cached === undefined) return { misses: 0, reads: 0 };
  const parsed = SCHEMA_CACHE_READ_COUNTS.safeParse(JSON.parse(input.cached));
  return parsed.success ? parsed.data : { misses: 0, reads: 0 };
};
