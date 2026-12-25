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
  latencyMs: { p50: 1_000, p75: 1_500, p90: 2_000, p99: 9_000 },
  uptimePct: { last5m: 100, last30m: 99.5 },
  zdr: false,
};

const TOKENS = { input: 20_000, output: 100, reason: null };

const OBSERVED_WITHIN: ObservedCall = {
  totalMs: 5_000,
  firstTokenMs: 1_000,
  speedTps: 50,
  widestGapMs: 300,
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
    },
    expect: { cause: 'within' },
  },
  {
    description: 'an ask at exactly the slow mark: within',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [asServed({ ...OBSERVED_WITHIN, totalMs: 15_000 })],
      tokens: TOKENS,
      speedFloorTps: null,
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
          observed: { ...OBSERVED_WITHIN, totalMs: 14_000, firstTokenMs: null },
        },
        asServed({ ...OBSERVED_WITHIN, totalMs: 3_000 }),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
    },
    expect: { cause: 'walk' },
  },
  {
    description: 'a slow ask whose excess is the first token wait: latent',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [
        asServed({ ...OBSERVED_WITHIN, totalMs: 16_000, firstTokenMs: 14_000 }),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
    },
    expect: { cause: 'latent' },
  },
  {
    description: 'a slow ask whose excess is one long pause: stalled',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [
        asServed({ ...OBSERVED_WITHIN, totalMs: 16_000, widestGapMs: 12_000 }),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
    },
    expect: { cause: 'stalled' },
  },
  {
    description: 'a slow ask whose excess is a slow stream: crawl',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [
        asServed({ ...OBSERVED_WITHIN, totalMs: 16_000, widestGapMs: 500 }),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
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
    },
    expect: { cause: 'within' },
  },
  {
    description:
      'not slow, with a long answer of 10s+ at the reported rate: length',
    given: {
      served: ENDPOINT_WAFER,
      attempts: [asServed({ ...OBSERVED_WITHIN, totalMs: 22_000 })],
      tokens: { ...TOKENS, output: 1_000 },
      speedFloorTps: null,
    },
    expect: { cause: 'length' },
  },
  {
    description: 'no served endpoint known: no expected time, so never slow',
    given: {
      served: null,
      attempts: [asServed({ ...OBSERVED_WITHIN, totalMs: 60_000 })],
      tokens: TOKENS,
      speedFloorTps: null,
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
    });
    expect(time?.estimated.expectedMs).toEqual(1_000 + 2_000 + 2_000);
  });

  test('with no output tokens reported, the length reads the observed estimate', () => {
    const time = asSupplyTime({
      served: ENDPOINT_WAFER,
      attempts: [asServed({ ...OBSERVED_WITHIN, outputTokensEst: 200 })],
      tokens: { input: 20_000, output: null, reason: null },
      speedFloorTps: null,
    });
    expect(time?.estimated.expectedMs).toEqual(1_000 + 2_000 + 4_000);
  });

  test('the record groups reported, estimated, and observed figures', () => {
    const time = asSupplyTime({
      served: ENDPOINT_WAFER,
      attempts: [
        { tag: 'phala', outcome: 'throttled', observed: null },
        {
          tag: 'relace',
          outcome: 'crawl',
          observed: { ...OBSERVED_WITHIN, totalMs: 2_500 },
        },
        asServed(OBSERVED_WITHIN),
      ],
      tokens: TOKENS,
      speedFloorTps: null,
    });
    expect(time).toEqual({
      reported: {
        latencyMs: { p50: 1_000, p99: 9_000 },
        throughputTps: 50,
        uptimePct: { last5m: 100, last30m: 99.5 },
      },
      estimated: { expectedMs: 5_000 },
      observed: {
        totalMs: 7_500,
        firstTokenMs: 1_000,
        speedTps: 50,
        widestGapMs: 300,
        walkMs: 2_500,
        tokens: TOKENS,
      },
      cause: 'within',
    });
  });
});
