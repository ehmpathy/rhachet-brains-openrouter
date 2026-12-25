/**
 * .what = how many prompt tokens an ask must bill before its miss counts
 * .why = hosts cache only past a minimum prefix; a short ask that reads no cache
 *        proves naught about the host, and must never flag it (F16)
 */
const CACHE_MISS_PROMPT_TOKENS_MIN = 1024;

/**
 * .what = is this reply a warm miss that counts toward the flag
 * .why = only a warm ask, long enough to cache, that read none is evidence
 */
export const isCacheMissCountable = (input: {
  warm: boolean;
  tokens: { prompt: number; cached: number };
}): boolean =>
  input.warm &&
  input.tokens.prompt >= CACHE_MISS_PROMPT_TOKENS_MIN &&
  input.tokens.cached === 0;
