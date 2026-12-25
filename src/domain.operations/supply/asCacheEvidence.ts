import { type IsoTimeStamp, isIsoTimeStamp } from 'iso-time';
import { z } from 'zod';

/**
 * .what = what this machine has seen a host read from its cache on one model
 * .why = the counts and the flag live in one record, so one write commits them
 *        together and the flag can never drift from the counts it follows
 */
export type CacheEvidence = {
  misses: number; // warm misses in the window
  reads: number; // reads in the window
  lastAt: IsoTimeStamp | null; // the last reply counted; the window runs from it
  flaggedUntil: IsoTimeStamp | null; // the flag's end; null = not flagged
};

/**
 * .what = a host's evidence with naught seen
 * .why = an absent, unreadable, or wrong-shape record reads as this, so a
 *        corrupt record never refuses an ask, nor flags a host
 */
export const CACHE_EVIDENCE_NONE: CacheEvidence = {
  misses: 0,
  reads: 0,
  lastAt: null,
  flaggedUntil: null,
};

/**
 * .what = one iso timestamp, or null
 * .why = the two stamps of the record share one shape check
 */
const SCHEMA_STAMP_OR_NULL = z
  .custom<IsoTimeStamp>(
    (stamp) => typeof stamp === 'string' && isIsoTimeStamp(stamp),
  )
  .nullable();

/**
 * .what = the shape a host's evidence record holds
 * .why = one schema, shared by the read and the reduce
 */
const SCHEMA_CACHE_EVIDENCE = z.object({
  misses: z.number().int().min(0),
  reads: z.number().int().min(0),
  lastAt: SCHEMA_STAMP_OR_NULL,
  flaggedUntil: SCHEMA_STAMP_OR_NULL,
});

/**
 * .what = the evidence a host's record holds; an absent or wrong-shape entry holds none
 * .why = the store already reads non-json as absent (`asCachedJsonOrMiss`);
 *        this reads a json entry of a wrong shape as empty
 */
export const asCacheEvidence = (input: {
  cached: string | undefined;
}): CacheEvidence => {
  if (input.cached === undefined) return CACHE_EVIDENCE_NONE;
  const parsed = SCHEMA_CACHE_EVIDENCE.safeParse(JSON.parse(input.cached));
  return parsed.success ? parsed.data : CACHE_EVIDENCE_NONE;
};
