import { MalfunctionError } from 'helpful-errors';

/**
 * .what = the cache-read records did not settle: every compare-and-set try lost its race
 * .why = a named class, so the one caller that may absorb it (the observer of a
 *        reply already served) allowlists exactly this, and all else rethrows
 */
export class CacheRecordsContendedError extends MalfunctionError {}
