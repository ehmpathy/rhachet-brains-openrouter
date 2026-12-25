import OpenAI from 'openai';
import { getError, given, then, useThen, when } from 'test-fns';

import { STREAM_CLOCKS_OFF } from '../../.test/assets/STREAM_CLOCKS_OFF';
import { HostFaultError } from '../../domain.objects/HostFaultError';
import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { asSupplyFilters } from './asSupplyFilters';
import { getOneCompletionFromEndpoint } from './getOneCompletionFromEndpoint';

const ENDPOINT: OpenRouterEndpoint = {
  providerName: 'cheap',
  tag: 'cheap',
  quantization: null,
  supportedParameters: [],
  pricePromptUsdPerToken: 0.0000001,
  priceCompletionUsdPerToken: 0.0000005,
  throughputTps: 80,
  maxCompletionTokens: null,
  latency: { p50: null, p75: null, p90: null, p99: null },
  uptimePct: { last5m: null, last30m: null },
  zdr: true,
};

/**
 * .what = a fake client whose open answers a 429 at once
 * .why = the reply lands before any clock can fire; the hop must read it
 *
 * .note = the cast stands in for the full client; only `chat.completions.create`
 *         is reached. removal: when the context declares that one method as its
 *         own structural type
 */
const OPENAI_THROTTLED = {
  chat: {
    completions: {
      create: async () => {
        throw new OpenAI.APIError(
          429,
          undefined,
          'host error from cheap',
          new Headers({ 'retry-after': '1' }),
        );
      },
    },
  },
} as unknown as OpenAI;

describe('getOneCompletionFromEndpoint', () => {
  // .why = a clamp: a fired clock once won over a reply that had already landed, so a
  //        429 read as a stall under load (measured 2026-12-25 in the unit suite)
  given('[case1] a 429 that has landed when the bound fires', () => {
    when('[t0] the hop runs with a bound of 0ms', () => {
      const scene = useThen('it rejects', async () => ({
        error: await getError(
          getOneCompletionFromEndpoint(
            {
              request: {
                model: 'deepseek/deepseek-v4.1-flash',
                messages: [{ role: 'user', content: 'hi' }],
              },
              filters: asSupplyFilters({ segment: 'floor' }),
              endpoint: ENDPOINT,
              clocks: STREAM_CLOCKS_OFF,
              bound: { milliseconds: 0 },
            },
            { openai: OPENAI_THROTTLED },
          ),
        ),
      }));

      then('the hop reads the 429 it got, never a stall', () => {
        expect(scene.error).toBeInstanceOf(OpenAI.APIError);
        expect(scene.error).not.toBeInstanceOf(HostFaultError);
      });
    });
  });
});
