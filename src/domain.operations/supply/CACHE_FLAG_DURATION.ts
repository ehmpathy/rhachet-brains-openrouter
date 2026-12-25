/**
 * .what = how long a host stays flagged after it reads no cache on warm asks
 * .why = long enough that no `cache` ask pays to learn it twice in a week; a
 *        read clears it sooner (F4)
 */
export const CACHE_FLAG_DURATION = { days: 7 };
