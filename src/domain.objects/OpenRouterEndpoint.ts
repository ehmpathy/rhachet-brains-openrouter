/**
 * .what = one openrouter endpoint of a model: a provider that serves it, at a price and a speed
 * .why = the supply promises (speed, region, precision, privacy, price) are checked against
 *        these fields; the floor ranks by them
 */
export type OpenRouterEndpoint = {
  providerName: string;
  tag: string;
  quantization: string | null;
  supportedParameters: string[];
  pricePromptUsdPerToken: number;
  priceCompletionUsdPerToken: number;
  priceCacheReadUsdPerToken: number | null; // the listed rate for a cached input token; null where the host lists none
  throughputTps: number | null;
  maxCompletionTokens: number | null; // the most output tokens the host returns; null where openrouter lists none
  zdr: boolean; // on openrouter's zero-data-retention list
};
