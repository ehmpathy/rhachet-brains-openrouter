import type { IsoDuration } from 'iso-time';
import { z } from 'zod';

import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { asOpenRouterBodyChecked } from './asOpenRouterBodyChecked';

/**
 * .what = a 30-min percentile figure, as openrouter sends it
 * .why = latency and throughput share this shape; any percentile may be null
 */
const SCHEMA_PERCENTILES = z.object({
  p50: z.number().nullish(),
  p75: z.number().nullish(),
  p90: z.number().nullish(),
  p99: z.number().nullish(),
});

/**
 * .what = the fields this package reads from `/models/:id/endpoints`
 * .why = openrouter's own field names; each feeds a supply promise
 *
 * .note = `pricing` is openrouter's own field name
 * .note = throughput arrives as a number, as percentiles, or as null
 * .note = latency and uptime are visible only on an authenticated read
 */
const SCHEMA_ENDPOINTS_BODY = z.object({
  data: z.object({
    endpoints: z.array(
      z.object({
        provider_name: z.string(),
        tag: z.string().nullish(),
        quantization: z.string().nullish(),
        supported_parameters: z.array(z.string()).nullish(),
        pricing: z.object({
          prompt: z.union([z.string(), z.number()]),
          completion: z.union([z.string(), z.number()]),
        }),
        throughput_last_30m: z
          .union([z.number(), SCHEMA_PERCENTILES])
          .nullish(),
        max_completion_tokens: z.number().nullish(),
        latency_last_30m: SCHEMA_PERCENTILES.nullish(),
        uptime_last_5m: z.number().nullish(),
        uptime_last_30m: z.number().nullish(),
      }),
    ),
  }),
});

type RawEndpoint = z.infer<
  typeof SCHEMA_ENDPOINTS_BODY
>['data']['endpoints'][number];

/**
 * .what = an endpoint's speed, in tokens per second, as its 30-min p50
 * .why = openrouter reports either a bare number or percentiles; the speed
 *        promise reads the median
 */
const asThroughputTps = (input: {
  throughput: RawEndpoint['throughput_last_30m'];
}): number | null => {
  if (typeof input.throughput === 'number') return input.throughput;
  return input.throughput?.p50 ?? null;
};

/**
 * .what = one percentile of time to first token, cast from openrouter's ms
 * .why = openrouter sends a bare ms number; the endpoint holds a duration
 */
const asLatencyDuration = (input: {
  ms: number | null | undefined;
}): IsoDuration | null =>
  typeof input.ms === 'number' ? { milliseconds: input.ms } : null;

/**
 * .what = an endpoint's time to first token, per percentile
 * .why = the latency words read a named percentile; an absent one reads null,
 *        and a null fails its step (F9)
 */
const asLatency = (input: {
  latency: RawEndpoint['latency_last_30m'];
}): OpenRouterEndpoint['latency'] => ({
  p50: asLatencyDuration({ ms: input.latency?.p50 }),
  p75: asLatencyDuration({ ms: input.latency?.p75 }),
  p90: asLatencyDuration({ ms: input.latency?.p90 }),
  p99: asLatencyDuration({ ms: input.latency?.p99 }),
});

/**
 * .what = the endpoints of one model, cast from openrouter's reply into our shape
 * .why = the supply promises are checked against these fields; a drifted reply
 *        fails loud rather than misroute (`asOpenRouterBodyChecked`)
 *
 * .note = `zdr` is absent here; it comes from a separate read, joined by the sdk
 */
export const asOpenRouterEndpoints = (input: {
  body: unknown;
  model: string;
}): Omit<OpenRouterEndpoint, 'zdr'>[] =>
  asOpenRouterBodyChecked({
    body: input.body,
    schema: SCHEMA_ENDPOINTS_BODY,
    read: `/models/${input.model}/endpoints`,
  }).data.endpoints.map((raw) => ({
    providerName: raw.provider_name,
    tag: raw.tag ?? raw.provider_name,
    quantization: raw.quantization ?? null,
    supportedParameters: raw.supported_parameters ?? [],
    pricePromptUsdPerToken: Number(raw.pricing.prompt),
    priceCompletionUsdPerToken: Number(raw.pricing.completion),
    throughputTps: asThroughputTps({ throughput: raw.throughput_last_30m }),
    maxCompletionTokens: raw.max_completion_tokens ?? null,
    latency: asLatency({ latency: raw.latency_last_30m }),
    uptimePct: {
      last5m: raw.uptime_last_5m ?? null,
      last30m: raw.uptime_last_30m ?? null,
    },
  }));
