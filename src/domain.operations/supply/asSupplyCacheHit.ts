/**
 * .what = the share of a reply's prompt tokens the host read from its cache, to 2 places
 * .why = a caller reads one number per reply for its hit rate
 *
 * .note = a reply that billed no prompt tokens read none: 0, never NaN
 * .note = a share is at most 1, a ceiling on the display. a reply can report
 *         more cached tokens than prompt tokens only by a provider fault;
 *         `asBrainSizeTokens` clamps the uncached part at 0, so such a reply
 *         reads `prompt = cached` and a hit of 1 — one clamp, at one seam
 */
export const asSupplyCacheHit = (input: {
  tokens: { prompt: number; cached: number };
}): number => {
  if (input.tokens.prompt <= 0) return 0;
  const share = Math.min(input.tokens.cached / input.tokens.prompt, 1);
  return Math.round(share * 100) / 100;
};
