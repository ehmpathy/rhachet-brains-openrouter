import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { getOneQualifiedSet } from './getOneQualifiedSet';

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

const asVerdict = (input: {
  tag: string;
  failed: string | null;
  skipped: string | null;
}) => ({
  endpoint: genEndpoint({ tag: input.tag }),
  failed: input.failed,
  skipped: input.skipped,
});

const SKIP = 'skip: record (observed 2 bad calls in 15 min)';

describe('getOneQualifiedSet', () => {
  const TEST_CASES: {
    description: string;
    given: Parameters<typeof getOneQualifiedSet>[0];
    expect: { tags: string[]; skipsLifted: boolean };
  }[] = [
    {
      description: 'a failed host and a skipped host both drop out, order kept',
      given: {
        verdicts: [
          asVerdict({ tag: 'a', failed: null, skipped: null }),
          asVerdict({ tag: 'b', failed: 'region=usa', skipped: null }),
          asVerdict({ tag: 'c', failed: null, skipped: SKIP }),
          asVerdict({ tag: 'd', failed: null, skipped: null }),
        ],
      },
      expect: { tags: ['a', 'd'], skipsLifted: false },
    },
    {
      description: 'every kept host would sit out: the skips lift',
      given: {
        verdicts: [
          asVerdict({ tag: 'a', failed: 'region=usa', skipped: null }),
          asVerdict({ tag: 'b', failed: null, skipped: SKIP }),
          asVerdict({ tag: 'c', failed: null, skipped: SKIP }),
        ],
      },
      expect: { tags: ['b', 'c'], skipsLifted: true },
    },
    {
      description: 'no host keeps every promise: an empty set',
      given: {
        verdicts: [
          asVerdict({ tag: 'a', failed: 'region=usa', skipped: null }),
        ],
      },
      expect: { tags: [], skipsLifted: true },
    },
  ];
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      const result = getOneQualifiedSet(thisCase.given);
      expect({
        tags: result.qualified.map((e) => e.tag),
        skipsLifted: result.skipsLifted,
      }).toEqual(thisCase.expect);
    }),
  );
});
