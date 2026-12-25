/**
 * .what = one openrouter endpoint of a model: a provider that serves it, at a price and a speed
 * .why = the supply promises (speed, latency, uptime, region, precision, privacy, price)
 *        are checked against these fields; the floor ranks by them
 *
 * .note = every figure here is reported: openrouter publishes it on
 *         `/models/:id/endpoints`, over its own windows
 * .note = `throughputTps` is the 30-min p50, end-to-end: output tokens ÷ (wait for
 *         the first token + stream time), pooled over every caller
 * .note = `latencyMs` is time to first token, 30-min percentiles; null where unreported
 * .note = `uptimePct` excludes rate-limited requests; null where unreported
 */
export type OpenRouterEndpoint = {
  providerName: string;
  tag: string;
  quantization: string | null;
  supportedParameters: string[];
  pricePromptUsdPerToken: number;
  priceCompletionUsdPerToken: number;
  throughputTps: number | null;
  maxCompletionTokens: number | null; // the most output tokens the host returns; null where openrouter lists none
  latencyMs: {
    p50: number | null;
    p75: number | null;
    p90: number | null;
    p99: number | null;
  };
  uptimePct: { last5m: number | null; last30m: number | null };
  zdr: boolean; // on openrouter's zero-data-retention list
};
