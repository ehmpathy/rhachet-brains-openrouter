import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { getOneThrottleRetryQueue } from './getOneThrottleRetryQueue';

const genEndpoint = (input: { tag: string }): OpenRouterEndpoint => ({
  providerName: 'A',
  tag: input.tag,
  quantization: null,
  supportedParameters: [],
  pricePromptUsdPerToken: 0.00000003,
  priceCompletionUsdPerToken: 0.0000005,
  throughputTps: 120,
  maxCompletionTokens: null,
  latency: { p50: null, p75: null, p90: null, p99: null },
  uptimePct: { last5m: 99.5, last30m: 99.8 },
  zdr: true,
});

const QUALIFIED = ['a', 'b', 'c', 'd'].map((tag) => genEndpoint({ tag }));
const asThrottled = (tags: string[]): FloorAttempt[] =>
  tags.map((tag) => ({ tag, outcome: 'throttled', observed: null }));

describe('getOneThrottleRetryQueue', () => {
  const TEST_CASES: {
    description: string;
    given: Parameters<typeof getOneThrottleRetryQueue>[0];
    expect: { tags: string[] };
  }[] = [
    {
      description: 'one throttled send: two more owed, from the head',
      given: { qualified: QUALIFIED, attempts: asThrottled(['a']) },
      expect: { tags: ['a', 'b'] },
    },
    {
      description: 'two throttled sends: one more owed',
      given: { qualified: QUALIFIED, attempts: asThrottled(['a', 'b']) },
      expect: { tags: ['a'] },
    },
    {
      description: 'three sends made: none owed',
      given: { qualified: QUALIFIED, attempts: asThrottled(['a', 'b', 'c']) },
      expect: { tags: [] },
    },
    {
      description: 'fewer hosts than sends owed: each host once',
      given: { qualified: QUALIFIED.slice(0, 1), attempts: asThrottled(['a']) },
      expect: { tags: ['a'] },
    },
  ];
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(
        getOneThrottleRetryQueue(thisCase.given).map((e) => e.tag),
      ).toEqual(thisCase.expect.tags);
    }),
  );
});
