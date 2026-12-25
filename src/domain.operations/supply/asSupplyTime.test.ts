import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import type { ObservedCall } from '../../domain.objects/ObservedCall';
import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import type { SupplyTime } from '../../domain.objects/SupplyTime';
import { asSupplyTime } from './asSupplyTime';

/**
 * .what = a served host that reports p50 latency 1s and p50 throughput 50 tok/s
 * .why = with 20k input tokens (2s read) and 100 output tokens (2s stream), the
 *        expected time is 5s, so the slow mark is max(15s, 8s) = 15s
 */
const ENDPOINT_WAFER: OpenRouterEndpoint = {
  providerName: 'Wafer',
  tag: 'wafer',
  quantization: 'fp8',
  supportedParameters: [],
  pricePromptUsdPerToken: 0.000_000_075,
  priceCompletionUsdPerToken: 0.000_001_2,
  throughputTps: 50,
  maxCompletionTokens: null,
  latency: {
    p50: { milliseconds: 1_000 },
    p75: { milliseconds: 1_500 },
    p90: { milliseconds: 2_000 },
    p99: { milliseconds: 9_000 },
  },
  uptimePct: { last5m: 100, last30m: 99.5 },
  zdr: false,
};

const TOKENS = { input: 20_000, output: 100, reason: null };

const OBSERVED_WITHIN: ObservedCall = {
  total: { milliseconds: 5_000 },
  firstToken: { milliseconds: 1_000 },
  speedTps: 50,
  widestGap: { milliseconds: 300 },
  outputTokensEst: 100,
};

const asServed = (observed: ObservedCall): FloorAttempt => ({
  tag: 'wafer',
  outcome: 'served',
  observed,
});

const TEST_CASES: {
  description: string;
  given: Parameters<typeof asSupplyTime>[0];
  expect: { cause: SupplyTime['cause'] | null };
}[] = [
  {
    description: 'no served attempt: no time record',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [{ tag: 'wafer', outcome: 'throttled', observed: null }],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0,
    },
    expect: { cause: null },
  },
  {
    description: 'a served attempt with no observed figures: no time record',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [{ tag: 'wafer', outcome: 'served', observed: null }],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0,
    },
    expect: { cause: null },
  },
  {
    description: 'an ask in its expected time: within',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [asServed(OBSERVED_WITHIN)],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0,
    },
    expect: { cause: 'within' },
  },
  {
    description: 'an ask at exactly the slow mark: within',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [
        asServed({ ...OBSERVED_WITHIN, total: { milliseconds: 15_000 } }),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0,
    },
    expect: { cause: 'within' },
  },
  {
    description: 'a slow ask whose excess is the hops before: walk',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [
        {
          tag: 'phala',
          outcome: 'latent',
          observed: {
            ...OBSERVED_WITHIN,
            total: { milliseconds: 14_000 },
            firstToken: null,
          },
        },
        asServed({ ...OBSERVED_WITHIN, total: { milliseconds: 3_000 } }),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0,
    },
    expect: { cause: 'walk' },
  },
  {
    description: 'a slow ask whose excess is the first token wait: latent',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [
        asServed({
          ...OBSERVED_WITHIN,
          total: { milliseconds: 16_000 },
          firstToken: { milliseconds: 14_000 },
        }),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0,
    },
    expect: { cause: 'latent' },
  },
  {
    description: 'a slow ask whose excess is one long pause: stalled',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [
        asServed({
          ...OBSERVED_WITHIN,
          total: { milliseconds: 16_000 },
          widestGap: { milliseconds: 12_000 },
        }),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0,
    },
    expect: { cause: 'stalled' },
  },
  {
    description: 'a slow ask whose excess is a slow stream: crawl',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [
        asServed({
          ...OBSERVED_WITHIN,
          total: { milliseconds: 16_000 },
          widestGap: { milliseconds: 500 },
        }),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0,
    },
    expect: { cause: 'crawl' },
  },
  {
    description: 'not slow, yet under the speed floor with 50+ tokens: crawl',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [asServed({ ...OBSERVED_WITHIN, speedTps: 20 })],
      tokens: TOKENS,
      speedFloorTps: 40,
      badCallShareAtPick: 0,
    },
    expect: { cause: 'crawl' },
  },
  {
    description: 'not slow, under the speed floor with under 50 tokens: within',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [
        asServed({ ...OBSERVED_WITHIN, speedTps: 20, outputTokensEst: 49 }),
      ],
      tokens: { ...TOKENS, output: 49 },
      speedFloorTps: 40,
      badCallShareAtPick: 0,
    },
    expect: { cause: 'within' },
  },
  {
    description:
      'not slow, with a long answer of 10s+ at the reported rate: length',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [
        asServed({ ...OBSERVED_WITHIN, total: { milliseconds: 22_000 } }),
      ],
      tokens: { ...TOKENS, output: 1_000 },
      speedFloorTps: null,
      badCallShareAtPick: 0,
    },
    expect: { cause: 'length' },
  },
  {
    description: 'no served endpoint known: no expected time, so never slow',
    given: {
      served: null,
      attempts: [
        asServed({ ...OBSERVED_WITHIN, total: { milliseconds: 60_000 } }),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0,
    },
    expect: { cause: 'within' },
  },
];

describe('asSupplyTime', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asSupplyTime(thisCase.given)?.cause ?? null).toEqual(
        thisCase.expect.cause,
      );
    }),
  );

  test('the expected time is reported p50 + read time + output ÷ reported rate', () => {
    const time = asSupplyTime({
      served: ENDPOINT_WAFER,
      attempts: [asServed(OBSERVED_WITHIN)],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0,
    });
    expect(time?.estimated.expected).toEqual({
      milliseconds: 1_000 + 2_000 + 2_000,
    });
  });

  test('with no output tokens reported, the length reads the observed estimate', () => {
    const time = asSupplyTime({
      served: ENDPOINT_WAFER,
      attempts: [asServed({ ...OBSERVED_WITHIN, outputTokensEst: 200 })],
      tokens: { input: 20_000, output: null, reason: null },
      speedFloorTps: null,
      badCallShareAtPick: 0,
    });
    expect(time?.estimated.expected).toEqual({
      milliseconds: 1_000 + 2_000 + 4_000,
    });
  });

  test('the record groups reported, estimated, and observed figures', () => {
    const time = asSupplyTime({
      served: ENDPOINT_WAFER,
      attempts: [
        { tag: 'phala', outcome: 'throttled', observed: null },
        {
          tag: 'relace',
          outcome: 'crawl',
          observed: { ...OBSERVED_WITHIN, total: { milliseconds: 2_500 } },
        },
        asServed(OBSERVED_WITHIN),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0,
    });
    expect(time).toEqual({
      reported: {
        latency: { p50: { milliseconds: 1_000 }, p99: { milliseconds: 9_000 } },
        throughputTps: 50,
        uptimePct: { last5m: 100, last30m: 99.5 },
      },
      estimated: { expected: { milliseconds: 5_000 } },
      observed: {
        total: { milliseconds: 7_500 },
        firstToken: { milliseconds: 1_000 },
        speedTps: 50,
        widestGap: { milliseconds: 300 },
        walk: { milliseconds: 2_500 },
        tokens: TOKENS,
        linkVerdict: 'host',
        badCallShareAtPick: 0,
      },
      cause: 'within',
    });
  });

  test('an ask with no cancel names no link verdict, and carries the share it was picked at', () => {
    const time = asSupplyTime({
      served: ENDPOINT_WAFER,
      attempts: [
        { tag: 'phala', outcome: 'throttled', observed: null },
        asServed(OBSERVED_WITHIN),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
      badCallShareAtPick: 0.25,
    });
    expect(time?.observed.linkVerdict).toEqual(null);
    expect(time?.observed.badCallShareAtPick).toEqual(0.25);
  });
});
