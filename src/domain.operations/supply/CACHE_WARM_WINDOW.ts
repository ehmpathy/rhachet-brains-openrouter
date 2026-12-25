/**
 * .what = how long a serve keeps a head warm on its host, and how long a host's read counts last
 * .why = one window for both: the served record must hold what the warm check
 *        reads, and a miss past it may be an eviction, never proof the host
 *        cannot cache (F4)
 */
export const CACHE_WARM_WINDOW = { minutes: 5 };
