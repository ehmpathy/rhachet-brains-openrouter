import { asStreamClocks } from './asStreamClocks';
import { asSupplyFilters, SUPPLY_FILTERS_NONE } from './asSupplyFilters';

const TEST_CASES: {
  description: string;
  given: Parameters<typeof asStreamClocks>[0];
  expect: { output: ReturnType<typeof asStreamClocks> };
}[] = [
  {
    description: 'no latency word and no speed word: only the stall clock runs',
    given: { filters: SUPPLY_FILTERS_NONE, tokensInput: 0, maxTokens: null },
    expect: {
      output: {
        latentMs: null,
        crawlFloorTps: null,
        crawlProbeMs: 2_000,
        crawlMarkTokens: 300,
        stallMs: 15_000,
      },
    },
  },
  {
    description: 'the bare latency word bounds the latent clock at its p99',
    given: {
      filters: asSupplyFilters({ segment: 'latency=max21s' }),
      tokensInput: 0,
      maxTokens: null,
    },
    expect: {
      output: {
        latentMs: 21_000,
        crawlFloorTps: null,
        crawlProbeMs: 2_000,
        crawlMarkTokens: 300,
        stallMs: 15_000,
      },
    },
  },
  {
    description: 'with p50 and p99 written, the latent clock reads p99',
    given: {
      filters: asSupplyFilters({
        segment: 'latency.p50=max2s&latency.p99=max21s',
      }),
      tokensInput: 0,
      maxTokens: null,
    },
    expect: {
      output: {
        latentMs: 21_000,
        crawlFloorTps: null,
        crawlProbeMs: 2_000,
        crawlMarkTokens: 300,
        stallMs: 15_000,
      },
    },
  },
  {
    description:
      'with no p99 written, the latent clock reads the highest written',
    given: {
      filters: asSupplyFilters({
        segment: 'latency.p50=max2s&latency.p90=max8s',
      }),
      tokensInput: 0,
      maxTokens: null,
    },
    expect: {
      output: {
        latentMs: 8_000,
        crawlFloorTps: null,
        crawlProbeMs: 2_000,
        crawlMarkTokens: 300,
        stallMs: 15_000,
      },
    },
  },
  {
    description: 'the read time grows with input tokens at 10k tok/s',
    given: {
      filters: asSupplyFilters({ segment: 'latency=max21s' }),
      tokensInput: 228_000,
      maxTokens: null,
    },
    expect: {
      output: {
        latentMs: 21_000 + 22_800,
        crawlFloorTps: null,
        crawlProbeMs: 2_000,
        crawlMarkTokens: 300,
        stallMs: 15_000,
      },
    },
  },
  {
    description: 'the crawl floor is half the slowest speed word',
    given: {
      filters: asSupplyFilters({
        segment: 'speed=min50tps&speed.p90=min40tps',
      }),
      tokensInput: 0,
      maxTokens: null,
    },
    expect: {
      output: {
        latentMs: null,
        crawlFloorTps: 20,
        crawlProbeMs: 2_000,
        crawlMarkTokens: 300,
        stallMs: 15_000,
      },
    },
  },
  {
    description: 'the crawl mark is 15% of max_tokens when set',
    given: {
      filters: asSupplyFilters({ segment: 'speed=min50tps' }),
      tokensInput: 0,
      maxTokens: 1_000,
    },
    expect: {
      output: {
        latentMs: null,
        crawlFloorTps: 25,
        crawlProbeMs: 2_000,
        crawlMarkTokens: 150,
        stallMs: 15_000,
      },
    },
  },
];

describe('asStreamClocks', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asStreamClocks(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});
