import OpenAI from 'openai';
import { getError, given, then, useThen, when } from 'test-fns';

import { asTimingsMasked } from '../../.test/assets/asTimingsMasked';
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

/**
 * .what = a fake client whose open never answers
 * .why = openrouter sends no headers until the host answers, so a silent host
 *        never opens the stream; only the latent clock can end the hop
 *
 * .note = the cast stands in for the full client; only `chat.completions.create`
 *         is reached. removal: when the context declares that one method as its
 *         own structural type
 */
const OPENAI_SILENT = {
  chat: {
    completions: {
      create: () => new Promise(() => undefined),
    },
  },
} as unknown as OpenAI;

/**
 * .what = a fake client whose stream opens, then throws a plain error on its first read
 * .why = a non-transport error rethrows; the hop must abort the stream first, so no
 *        socket stays open. the fake keeps the signal it was handed to prove it
 *
 * .note = deliberate mutation: `seen` is the fake's own scratch, set once per create
 * .note = the cast stands in for the full client; only `chat.completions.create`
 *         is reached. removal: when the context declares that one method as its
 *         own structural type
 */
const genOpenAiThrownOnRead = (): {
  openai: OpenAI;
  seen: { signal: AbortSignal | null };
} => {
  const seen: { signal: AbortSignal | null } = { signal: null };
  const openai = {
    chat: {
      completions: {
        create: async (_body: unknown, options: { signal: AbortSignal }) => {
          seen.signal = options.signal;
          return {
            controller: new AbortController(),
            [Symbol.asyncIterator]: () => ({
              next: async () => {
                throw new Error('a read the hop cannot name');
              },
            }),
          };
        },
      },
    },
  } as unknown as OpenAI;
  return { openai, seen };
};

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

  given('[case2] a host that never opens the stream', () => {
    when('[t0] the hop runs with a latent clock of 20ms', () => {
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
              clocks: { ...STREAM_CLOCKS_OFF, latentMs: 20 },
              bound: { seconds: 5 },
            },
            { openai: OPENAI_SILENT },
          ),
        ),
      }));

      then('it ends as a latent HostFaultError, with no first token', () => {
        expect(scene.error).toBeInstanceOf(HostFaultError);
        expect(
          scene.error instanceof HostFaultError ? scene.error.fault : null,
        ).toEqual('latent');
        expect(
          scene.error instanceof HostFaultError
            ? scene.error.observed?.firstToken
            : 'absent',
        ).toEqual(null);
      });

      then('the message a caller sees matches snapshot', () => {
        expect(
          asTimingsMasked({ value: scene.error.message }),
        ).toMatchSnapshot();
      });
    });
  });
  given(
    '[case3] a stream whose first read throws an error no fault names',
    () => {
      when('[t0] the hop runs', () => {
        const scene = useThen('it rejects', async () => {
          const fake = genOpenAiThrownOnRead();
          const error = await getError(
            getOneCompletionFromEndpoint(
              {
                request: {
                  model: 'deepseek/deepseek-v4.1-flash',
                  messages: [{ role: 'user', content: 'hi' }],
                },
                filters: asSupplyFilters({ segment: 'floor' }),
                endpoint: ENDPOINT,
                clocks: STREAM_CLOCKS_OFF,
                bound: { seconds: 5 },
              },
              { openai: fake.openai },
            ),
          );
          return { error, signal: fake.seen.signal };
        });

        then('the error rethrows as is, never as a host fault', () => {
          expect(scene.error.message).toEqual('a read the hop cannot name');
          expect(scene.error).not.toBeInstanceOf(HostFaultError);
        });

        then('the stream was aborted before the rethrow', () => {
          expect(scene.signal?.aborted).toEqual(true);
        });
      });
    },
  );
});
