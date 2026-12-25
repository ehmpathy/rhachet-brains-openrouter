import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { asHostFigureReads } from './asHostFigureReads';

const genEndpoint = (input: {
  tag: string;
  throughputTps: number | null;
}): OpenRouterEndpoint => ({
  providerName: 'A',
  tag: input.tag,
  quantization: null,
  supportedParameters: [],
  pricePromptUsdPerToken: 0.00000003,
  priceCompletionUsdPerToken: 0.0000005,
  throughputTps: input.throughputTps,
  maxCompletionTokens: null,
  latency: { p50: null, p75: null, p90: null, p99: null },
  uptimePct: { last5m: 99.5, last30m: 99.8 },
  zdr: true,
});

describe('asHostFigureReads', () => {
  const TEST_CASES: {
    description: string;
    given: Parameters<typeof asHostFigureReads>[0];
    expect: { output: ReturnType<typeof asHostFigureReads> };
  }[] = [
    {
      description: 'each endpoint reads its tag and reported p50',
      given: {
        endpoints: [
          genEndpoint({ tag: 'a', throughputTps: 120 }),
          genEndpoint({ tag: 'b', throughputTps: 48 }),
        ],
      },
      expect: {
        output: [
          { tag: 'a', throughputTps: 120 },
          { tag: 'b', throughputTps: 48 },
        ],
      },
    },
    {
      description: 'an unmeasured host reads null',
      given: { endpoints: [genEndpoint({ tag: 'a', throughputTps: null })] },
      expect: { output: [{ tag: 'a', throughputTps: null }] },
    },
    {
      description: 'no endpoints: no reads',
      given: { endpoints: [] },
      expect: { output: [] },
    },
  ];
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asHostFigureReads(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});
