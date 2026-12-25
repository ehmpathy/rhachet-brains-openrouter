import { asIsoTimeStamp } from 'iso-time';
import { getError, given, then, when } from 'test-fns';

import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import type { SupplyFilters } from './asSupplyFilters';
import { getAllQualifiedEndpoints } from './getAllQualifiedEndpoints';
import type { getOneHostView } from './getOneHostView';

const MODEL = 'deepseek/deepseek-v4.1-flash';

/**
 * .what = an endpoint fixture, shaped after the 2026-10-01 live read
 * .why = each case varies only the field it is about
 */
const genEndpoint = (input: {
  tag: string;
  promptPerMillion: number;
  completionPerMillion: number;
  tps: number | null;
  params: string[];
  zdr?: boolean;
  maxCompletionTokens?: number | null;
  latency?: OpenRouterEndpoint['latency'];
  uptimePct?: OpenRouterEndpoint['uptimePct'];
}): OpenRouterEndpoint => ({
  providerName: input.tag,
  tag: input.tag,
  quantization: 'fp8',
  supportedParameters: input.params,
  pricePromptUsdPerToken: input.promptPerMillion / 1e6,
  priceCompletionUsdPerToken: input.completionPerMillion / 1e6,
  throughputTps: input.tps,
  maxCompletionTokens: input.maxCompletionTokens ?? null,
  latency: input.latency ?? {
    p50: { milliseconds: 800 },
    p75: { milliseconds: 1200 },
    p90: { milliseconds: 2000 },
    p99: { milliseconds: 5000 },
  },
  uptimePct: input.uptimePct ?? { last5m: 99.5, last30m: 99.8 },
  zdr: input.zdr ?? true,
});

// cheap input, dear output, no response_format — relace's shape
const endpointInputCheap = genEndpoint({
  tag: 'relace',
  promptPerMillion: 0.03,
  completionPerMillion: 0.6,
  tps: 71,
  params: ['tools'],
});

// dear input, cheap output, with response_format
const endpointOutputCheap = genEndpoint({
  tag: 'dekallm',
  promptPerMillion: 0.2,
  completionPerMillion: 0.1,
  tps: 60,
  params: ['tools', 'response_format'],
});

// cheapest of all, but slow
const endpointSlow = genEndpoint({
  tag: 'crawl',
  promptPerMillion: 0.01,
  completionPerMillion: 0.01,
  tps: 12,
  params: ['tools', 'response_format'],
});

const FILTERS_FLOOR: SupplyFilters = {
  floor: true,
  speedMinTps: 50,
  speedTailMinTps: { p75: null, p90: null, p99: null },
  latencyMaxSec: { p50: null, p75: null, p90: null, p99: null },
  uptimeMinPct: null,
  region: null,
  precision: null,
  privacy: null,
  priceMaxUsdPerMillion: null,
  sort: null,
};

const ENDPOINTS = [endpointInputCheap, endpointOutputCheap, endpointSlow];

describe('getAllQualifiedEndpoints', () => {
  const TEST_CASES = [
    {
      description: 'a text ask heads with the cheapest-input endpoint',
      given: { paramsRequired: [], tokens: { input: 22000 } },
      expect: { head: 'relace' },
    },
    {
      description:
        'a short ask still heads with the cheapest-input endpoint — the output rate never moves the rank',
      given: { paramsRequired: [], tokens: { input: 10 } },
      expect: { head: 'relace' },
    },
    {
      description:
        'a schema ask drops the endpoint without response_format before the rank',
      given: {
        paramsRequired: ['response_format'],
        tokens: { input: 22000 },
      },
      expect: { head: 'dekallm' },
    },
  ];

  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      const result = getAllQualifiedEndpoints({
        model: MODEL,
        hostViews: {},
        hostReads: {},
        tagsJsonIgnored: [],
        tokensThoughtBudget: null,
        endpoints: ENDPOINTS,
        filters: FILTERS_FLOOR,
        paramsRequired: thisCase.given.paramsRequired,
        tokens: thisCase.given.tokens,
      });
      expect(result.qualified[0]?.tag).toEqual(thisCase.expect.head);
      expect(result.qualified.map((e) => e.tag)).not.toContain('crawl');
    }),
  );

  // .why = case=4: a lane that races a deadline buys the fastest qualified host first
  test('sort=throughput tries the fastest qualified host first, and still keeps every promise', () => {
    const hostA = genEndpoint({
      tag: 'a-cheap',
      promptPerMillion: 0.03,
      completionPerMillion: 0.1,
      tps: 60,
      params: [],
    });
    const hostB = genEndpoint({
      tag: 'b-mid',
      promptPerMillion: 0.06,
      completionPerMillion: 0.1,
      tps: 180,
      params: [],
    });
    const hostC = genEndpoint({
      tag: 'c-dear',
      promptPerMillion: 0.09,
      completionPerMillion: 0.1,
      tps: 120,
      params: [],
    });
    const given = {
      model: MODEL,
      tagsJsonIgnored: [],
      tokensThoughtBudget: null,
      endpoints: [hostA, hostB, hostC, endpointSlow],
      paramsRequired: [],
      tokens: { input: 22000 },
    };
    const sorted = getAllQualifiedEndpoints({
      hostViews: {},
      hostReads: {},
      ...given,
      filters: { ...FILTERS_FLOOR, sort: 'throughput' },
    });
    expect(sorted.qualified.map((e) => e.tag)).toEqual([
      'b-mid',
      'c-dear',
      'a-cheap',
    ]);
    const unsorted = getAllQualifiedEndpoints({
      hostViews: {},
      hostReads: {},
      ...given,
      filters: FILTERS_FLOOR,
    });
    expect(unsorted.qualified.map((e) => e.tag)).toEqual([
      'a-cheap',
      'b-mid',
      'c-dear',
    ]);
  });

  test('an endpoint with no rate never heads the floor', () => {
    const endpointUnpriced = genEndpoint({
      tag: 'unpriced',
      promptPerMillion: Number.NaN,
      completionPerMillion: Number.NaN,
      tps: 90,
      params: ['tools', 'response_format'],
    });
    const result = getAllQualifiedEndpoints({
      model: MODEL,
      hostViews: {},
      hostReads: {},
      tagsJsonIgnored: [],
      tokensThoughtBudget: null,
      endpoints: [endpointUnpriced, endpointOutputCheap, endpointInputCheap],
      filters: FILTERS_FLOOR,
      paramsRequired: [],
      tokens: { input: 22000 },
    });
    expect(result.qualified.map((e) => e.tag)).toEqual([
      'relace',
      'dekallm',
      'unpriced',
    ]);
  });

  test('among endpoints of equal cost, the fastest heads the floor', () => {
    const endpointTwinSlow = genEndpoint({
      tag: 'twin-slow',
      promptPerMillion: 0.1,
      completionPerMillion: 0.1,
      tps: 55,
      params: [],
    });
    const endpointTwinFast = genEndpoint({
      tag: 'twin-fast',
      promptPerMillion: 0.1,
      completionPerMillion: 0.1,
      tps: 95,
      params: [],
    });
    const result = getAllQualifiedEndpoints({
      model: MODEL,
      hostViews: {},
      hostReads: {},
      tagsJsonIgnored: [],
      tokensThoughtBudget: null,
      endpoints: [endpointTwinSlow, endpointTwinFast],
      filters: FILTERS_FLOOR,
      paramsRequired: [],
      tokens: { input: 1000 },
    });
    expect(result.qualified.map((e) => e.tag)).toEqual([
      'twin-fast',
      'twin-slow',
    ]);
  });

  test('privacy=full keeps only zdr endpoints, and names the cheaper one it dropped', () => {
    const endpointRetains = genEndpoint({
      tag: 'retains',
      promptPerMillion: 0.001,
      completionPerMillion: 0.001,
      tps: 90,
      params: [],
      zdr: false,
    });
    const result = getAllQualifiedEndpoints({
      model: MODEL,
      hostViews: {},
      hostReads: {},
      tagsJsonIgnored: [],
      tokensThoughtBudget: null,
      endpoints: [endpointRetains, endpointInputCheap],
      filters: { ...FILTERS_FLOOR, privacy: 'full' },
      paramsRequired: [],
      tokens: { input: 1000 },
    });
    expect(result.qualified.map((e) => e.tag)).toEqual(['relace']);
    expect(
      result.verdicts.find((v) => v.endpoint.tag === 'retains')?.failed,
    ).toEqual('privacy=full (zdr list)');
  });

  test('region=usa keeps only usa-region tags, never a base tag', () => {
    // .why = a provider's domicile is not its datacenter (forbidden cell)
    const endpoints = [
      'deepinfra',
      'deepinfra/us',
      'acme/us-east',
      'acme/eu',
      'acme/usa', // .why = an unpublished form; not assumed to be the us region (F1)
      'acme/user', // .why = a part that merely starts with "us" is not a region
    ].map((tag) =>
      genEndpoint({
        tag,
        promptPerMillion: 0.1,
        completionPerMillion: 0.1,
        tps: 90,
        params: [],
      }),
    );
    const result = getAllQualifiedEndpoints({
      model: MODEL,
      hostViews: {},
      hostReads: {},
      tagsJsonIgnored: [],
      tokensThoughtBudget: null,
      endpoints,
      filters: { ...FILTERS_FLOOR, region: 'usa' },
      paramsRequired: [],
      tokens: { input: 1000 },
    });
    expect(result.qualified.map((e) => e.tag).sort()).toEqual([
      'acme/us-east',
      'deepinfra/us',
    ]);
    expect(
      result.verdicts.find((v) => v.endpoint.tag === 'deepinfra')?.failed,
    ).toEqual('region=usa');
  });

  test('precision keeps only endpoints that serve that quantization', () => {
    const endpointFp4 = {
      ...genEndpoint({
        tag: 'fp4-host',
        promptPerMillion: 0.001,
        completionPerMillion: 0.001,
        tps: 90,
        params: [],
      }),
      quantization: 'fp4',
    };
    const result = getAllQualifiedEndpoints({
      model: MODEL,
      hostViews: {},
      hostReads: {},
      tagsJsonIgnored: [],
      tokensThoughtBudget: null,
      endpoints: [endpointFp4, endpointInputCheap],
      filters: { ...FILTERS_FLOOR, precision: 'fp8' },
      paramsRequired: [],
      tokens: { input: 1000 },
    });
    expect(result.qualified.map((e) => e.tag)).toEqual(['relace']);
    expect(
      result.verdicts.find((v) => v.endpoint.tag === 'fp4-host')?.failed,
    ).toEqual('precision=fp8');
  });

  test('price.max drops an endpoint above the bound on either rate', () => {
    // .why = relace's input is under the bound, its output is over it
    const result = getAllQualifiedEndpoints({
      model: MODEL,
      hostViews: {},
      hostReads: {},
      tagsJsonIgnored: [],
      tokensThoughtBudget: null,
      endpoints: [endpointInputCheap, endpointOutputCheap],
      filters: { ...FILTERS_FLOOR, priceMaxUsdPerMillion: 0.5 },
      paramsRequired: [],
      tokens: { input: 1000 },
    });
    expect(result.qualified.map((e) => e.tag)).toEqual(['dekallm']);
    expect(
      result.verdicts.find((v) => v.endpoint.tag === 'relace')?.failed,
    ).toEqual('price.max=0.5usd/M');
  });

  test('every cheaper loser names the promise it failed', () => {
    const result = getAllQualifiedEndpoints({
      model: MODEL,
      hostViews: {},
      hostReads: {},
      tagsJsonIgnored: [],
      tokensThoughtBudget: null,
      endpoints: ENDPOINTS,
      filters: FILTERS_FLOOR,
      paramsRequired: ['response_format'],
      tokens: { input: 22000 },
    });
    const verdictOf = (tag: string) =>
      result.verdicts.find((v) => v.endpoint.tag === tag)?.failed;
    expect(verdictOf('crawl')).toEqual('speed>=50tps (reported)');
    expect(verdictOf('relace')).toEqual('supports(response_format)');
    expect(verdictOf('dekallm')).toBeNull();
  });

  // .why = measured 2026-10-02: a host that lists the schema params can still
  //        answer prose; once seen, a json ask must not send to it again
  test('a host this machine saw answer prose is skipped, and names the step', () => {
    const result = getAllQualifiedEndpoints({
      model: MODEL,
      hostViews: {},
      hostReads: {},
      tagsJsonIgnored: ['dekallm'],
      tokensThoughtBudget: null,
      endpoints: [endpointOutputCheap, endpointSlow],
      filters: { ...FILTERS_FLOOR, speedMinTps: null },
      paramsRequired: ['response_format'],
      tokens: { input: 1000 },
    });
    expect(result.qualified.map((e) => e.tag)).toEqual(['crawl']);
    expect(
      result.verdicts.find((v) => v.endpoint.tag === 'dekallm')?.failed,
    ).toEqual('honors(json) — no prose or 0-char reply seen, 7d');
    expect(result.funnel.map((f) => f.promise)).toContain(
      'honors(json) — no prose or 0-char reply seen, 7d',
    );
  });

  test('a json-memory step that empties the set names the z.string() fix', async () => {
    const error = await getError(async () =>
      getAllQualifiedEndpoints({
        model: MODEL,
        hostViews: {},
        hostReads: {},
        tagsJsonIgnored: ['dekallm'],
        tokensThoughtBudget: null,
        endpoints: [endpointOutputCheap],
        filters: FILTERS_FLOOR,
        paramsRequired: ['response_format'],
        tokens: { input: 100 },
      }),
    );
    expect(error.message).toContain('0 ← honors(json)');
    expect(error.message).toContain(
      'answered prose or 0 chars on this machine',
    );
    expect(error.message).toMatchSnapshot();
  });

  test('a schema step that empties the set names the z.string() fix', async () => {
    const error = await getError(async () =>
      getAllQualifiedEndpoints({
        model: MODEL,
        hostViews: {},
        hostReads: {},
        tagsJsonIgnored: [],
        tokensThoughtBudget: null,
        endpoints: [endpointInputCheap],
        filters: FILTERS_FLOOR,
        paramsRequired: ['response_format'],
        tokens: { input: 100 },
      }),
    );
    expect(error.message).toContain('0 ← supports(response_format)');
    expect(error.message).toContain('z.string()');
    expect(error.message).toMatchSnapshot();
  });

  test('a tools step that empties the set names the drop-the-param fix', async () => {
    const endpointToolless = genEndpoint({
      tag: 'toolless',
      promptPerMillion: 0.1,
      completionPerMillion: 0.1,
      tps: 90,
      params: ['response_format'],
    });
    const error = await getError(async () =>
      getAllQualifiedEndpoints({
        model: MODEL,
        hostViews: {},
        hostReads: {},
        tagsJsonIgnored: [],
        tokensThoughtBudget: null,
        endpoints: [endpointToolless],
        filters: FILTERS_FLOOR,
        paramsRequired: ['tools'],
        tokens: { input: 100 },
      }),
    );
    expect(error.message).toContain('0 ← supports(tools)');
    expect(error.message).toContain('drop that param from the ask');
    expect(error.message).not.toContain('z.string()');
    expect(error.message).toMatchSnapshot();
  });

  test('a filter step that empties the set names the slug fix', async () => {
    const error = await getError(async () =>
      getAllQualifiedEndpoints({
        model: MODEL,
        hostViews: {},
        hostReads: {},
        tagsJsonIgnored: [],
        tokensThoughtBudget: null,
        endpoints: [endpointSlow],
        filters: FILTERS_FLOOR,
        paramsRequired: [],
        tokens: { input: 100 },
      }),
    );
    expect(error.message).toContain('0 ← speed>=50tps (reported)');
    expect(error.message).toContain(
      'fix: speed=min12tps admits crawl, the best host seen (reported p50 12tps); or drop the word',
    );
    expect(error.message).not.toContain('z.string()');
  });

  test('a refusal names each endpoint, its input rate, and the promise it fails (case=4)', async () => {
    const error = await getError(async () =>
      getAllQualifiedEndpoints({
        model: MODEL,
        hostViews: {},
        hostReads: {},
        tagsJsonIgnored: [],
        tokensThoughtBudget: null,
        endpoints: ENDPOINTS,
        filters: { ...FILTERS_FLOOR, speedMinTps: 500 },
        paramsRequired: [],
        tokens: { input: 100 },
      }),
    );
    const rows = error.message
      .split('\n')
      .filter((line) => line.includes(' ✗ '));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('$0.01/M');
    expect(rows[0]).toContain('crawl');
    expect(rows[0]).toContain('speed>=500tps (reported)');
    expect(rows[0]).toContain('p50 12tps');
    expect(rows[2]).toContain('dekallm');
    expect(error.message).toMatchSnapshot();
  });

  test('a refusal under sort=throughput names its rows fastest first', async () => {
    const error = await getError(async () =>
      getAllQualifiedEndpoints({
        hostViews: {},
        hostReads: {},
        model: MODEL,
        tagsJsonIgnored: [],
        tokensThoughtBudget: null,
        endpoints: ENDPOINTS,
        filters: { ...FILTERS_FLOOR, speedMinTps: 500, sort: 'throughput' },
        paramsRequired: [],
        tokens: { input: 100 },
      }),
    );
    const rows = error.message
      .split('\n')
      .filter((line) => line.includes(' ✗ '));
    expect(error.message).toContain(
      'each endpoint, fastest first, its reported figures, and the promise it fails:',
    );
    expect(error.message).not.toContain('cheapest input rate first');
    expect(rows[0]).not.toContain('crawl');
    expect(error.message).toMatchSnapshot();
  });

  // .why = q6: a budget at or past a host's output limit leaves no room to answer; refuse before spend
  test('a thought budget at or past a host output limit drops that host; an unlisted limit stays', () => {
    const hostRoomy = genEndpoint({
      tag: 'roomy',
      promptPerMillion: 0.05,
      completionPerMillion: 0.1,
      tps: 90,
      params: [],
      maxCompletionTokens: 384_000,
    });
    const hostTight = genEndpoint({
      tag: 'tight',
      promptPerMillion: 0.02,
      completionPerMillion: 0.1,
      tps: 90,
      params: [],
      maxCompletionTokens: 8_000,
    });
    const hostUnlisted = genEndpoint({
      tag: 'unlisted',
      promptPerMillion: 0.04,
      completionPerMillion: 0.1,
      tps: 90,
      params: [],
    });
    const result = getAllQualifiedEndpoints({
      hostViews: {},
      hostReads: {},
      model: MODEL,
      tagsJsonIgnored: [],
      tokensThoughtBudget: 8_000,
      endpoints: [hostRoomy, hostTight, hostUnlisted],
      filters: FILTERS_FLOOR,
      paramsRequired: [],
      tokens: { input: 100 },
    });
    expect(result.qualified.map((e) => e.tag)).toEqual(['unlisted', 'roomy']);
    expect(
      result.verdicts.find((v) => v.endpoint.tag === 'tight')?.failed,
    ).toEqual('thought<output.max (budget 8,000 tokens)');
  });

  // .why = the number must be one a host could serve: a roomier host that lacks a param the
  //        ask needs is dropped before the thought step, so it must never set the number
  test('a thought-limit fix names the limit of a host that lists every needed param', async () => {
    const hostTight = genEndpoint({
      tag: 'tight',
      promptPerMillion: 0.02,
      completionPerMillion: 0.1,
      tps: 90,
      params: ['response_format'],
      maxCompletionTokens: 8_000,
    });
    const hostRoomyNoJson = genEndpoint({
      tag: 'roomy-nojson',
      promptPerMillion: 0.03,
      completionPerMillion: 0.1,
      tps: 90,
      params: [],
      maxCompletionTokens: 900_000,
    });
    const error = await getError(async () =>
      getAllQualifiedEndpoints({
        hostViews: {},
        hostReads: {},
        model: MODEL,
        tagsJsonIgnored: [],
        tokensThoughtBudget: 9_000,
        endpoints: [hostTight, hostRoomyNoJson],
        filters: FILTERS_FLOOR,
        paramsRequired: ['response_format'],
        tokens: { input: 100 },
      }),
    );
    expect(error.message).toContain(
      '0 ← thought<output.max (budget 9,000 tokens)',
    );
    expect(error.message).toContain('lower effort.budget.tokens below 8,000');
    expect(error.message).not.toContain('900000');
  });

  test('a thought-limit step that empties the set names a lower budget', async () => {
    const hostTight = genEndpoint({
      tag: 'tight',
      promptPerMillion: 0.02,
      completionPerMillion: 0.1,
      tps: 90,
      params: [],
      maxCompletionTokens: 8_000,
    });
    const error = await getError(async () =>
      getAllQualifiedEndpoints({
        hostViews: {},
        hostReads: {},
        model: MODEL,
        tagsJsonIgnored: [],
        tokensThoughtBudget: 9_000,
        endpoints: [hostTight],
        filters: FILTERS_FLOOR,
        paramsRequired: [],
        tokens: { input: 100 },
      }),
    );
    expect(error.message).toContain(
      '0 ← thought<output.max (budget 9,000 tokens)',
    );
    expect(error.message).toContain('lower effort.budget.tokens below 8,000'); // the fix names the number, never a guess
    expect(error.message).toMatchSnapshot();
  });

  // .why = case=6: a model whose hosts list no reasoning param, asked with an effort
  test('a reasoning step that empties the set names the drop-the-effort fix (case=6)', async () => {
    const error = await getError(async () =>
      getAllQualifiedEndpoints({
        hostViews: {},
        hostReads: {},
        model: MODEL,
        tagsJsonIgnored: [],
        tokensThoughtBudget: 4_000,
        endpoints: [endpointOutputCheap],
        filters: FILTERS_FLOOR,
        paramsRequired: ['reasoning'],
        tokens: { input: 100 },
      }),
    );
    expect(error.message).toContain('0 ← supports(reasoning)');
    expect(error.message).toContain('drop the effort from the ask');
    expect(error.message).toContain('no call was sent');
    expect(error.message).toMatchSnapshot();
  });

  // .why = bhrain's main shape: a json-schema ask with an effort, on hosts that honor json but list no reasoning
  test('a json ask with an effort, on hosts with json and no reasoning, names the reasoning step, never the json one', async () => {
    const error = await getError(async () =>
      getAllQualifiedEndpoints({
        hostViews: {},
        hostReads: {},
        model: MODEL,
        tagsJsonIgnored: [],
        tokensThoughtBudget: 4_000,
        endpoints: [endpointOutputCheap],
        filters: FILTERS_FLOOR,
        paramsRequired: ['response_format', 'reasoning'],
        tokens: { input: 100 },
      }),
    );
    expect(error.message).toContain('1 ← supports(response_format)');
    expect(error.message).toContain('0 ← supports(reasoning)');
    expect(error.message).toContain('drop the effort from the ask');
    expect(error.message).not.toContain('ask for a z.string() reply');
    expect(error.message).toMatchSnapshot();
  });

  /**
   * .what = a host view fixture: what this process's own calls say of one host
   * .why = each case sets only the counts it is about
   */
  const genView = (input: {
    badWithinWindow?: number;
    badDecayed?: number;
    goodDecayed?: number;
    speedsTps?: number[];
  }): ReturnType<typeof getOneHostView> => ({
    badWithinWindow: input.badWithinWindow ?? 0,
    badDecayed: input.badDecayed ?? 0,
    goodDecayed: input.goodDecayed ?? 0,
    speedsTps: input.speedsTps ?? [],
  });

  const FILTERS_BARE: SupplyFilters = { ...FILTERS_FLOOR, speedMinTps: null };

  given('[case1] a latency word bounds the reported p99', () => {
    const endpoints = [
      genEndpoint({
        tag: 'fast',
        promptPerMillion: 0.2,
        completionPerMillion: 0.2,
        tps: 80,
        params: [],
        latency: {
          p50: { milliseconds: 500 },
          p75: { milliseconds: 900 },
          p90: { milliseconds: 2000 },
          p99: { milliseconds: 5000 },
        },
      }),
      genEndpoint({
        tag: 'tail',
        promptPerMillion: 0.01,
        completionPerMillion: 0.01,
        tps: 80,
        params: [],
        latency: {
          p50: { milliseconds: 800 },
          p75: { milliseconds: 2000 },
          p90: { milliseconds: 9000 },
          p99: { milliseconds: 30000 },
        },
      }),
      genEndpoint({
        tag: 'unmeasured',
        promptPerMillion: 0.01,
        completionPerMillion: 0.01,
        tps: 80,
        params: [],
        latency: { p50: null, p75: null, p90: null, p99: null },
      }),
    ];
    when('[t0] the slug writes latency=max21s', () => {
      const result = getAllQualifiedEndpoints({
        tokensThoughtBudget: null,
        model: MODEL,
        hostViews: {},
        hostReads: {},
        tagsJsonIgnored: [],
        endpoints,
        filters: {
          ...FILTERS_BARE,
          latencyMaxSec: { p50: null, p75: null, p90: null, p99: 21 },
        },
        paramsRequired: [],
        tokens: { input: 1000 },
      });
      then('only the host whose p99 sits under the bound qualifies', () => {
        expect(result.qualified.map((e) => e.tag)).toEqual(['fast']);
      });
      then(
        'a p99 over the bound fails the latency word, labeled reported',
        () => {
          expect(
            result.verdicts.find((v) => v.endpoint.tag === 'tail')?.failed,
          ).toEqual('latency.p99<=21s (reported)');
        },
      );
      then('an unreported p99 fails too, never read as fast', () => {
        expect(
          result.verdicts.find((v) => v.endpoint.tag === 'unmeasured')?.failed,
        ).toEqual('latency.p99<=21s (reported)');
      });
    });
    const asLatencyRefusal = async (input: {
      endpoints: OpenRouterEndpoint[];
    }): Promise<Error> =>
      getError(async () =>
        getAllQualifiedEndpoints({
          tokensThoughtBudget: null,
          model: MODEL,
          hostViews: {},
          hostReads: {},
          tagsJsonIgnored: [],
          endpoints: input.endpoints,
          filters: {
            ...FILTERS_BARE,
            latencyMaxSec: { p50: null, p75: null, p90: null, p99: 1 },
          },
          paramsRequired: [],
          tokens: { input: 1000 },
        }),
      );
    when('[t1] no host reports a p99, and the bound empties the set', () => {
      then('the refusal names the upstream cause, not the bound', async () => {
        const error = await asLatencyRefusal({
          endpoints: [
            { ...endpoints[2]!, tag: 'quiet-a' },
            { ...endpoints[2]!, tag: 'quiet-b' },
          ],
        });
        expect(error.message).toContain(
          'fix: openrouter reports no latency.p99 figure for any host of this model; the word cannot be checked. drop the latency word, or retry later',
        );
        expect(error.message).not.toContain('raise the latency bound');
        expect(error.message).toMatchSnapshot();
      });
    });
    when('[t2] some host reports a p99 over the bound', () => {
      then(
        'the refusal names the bound that admits the fastest host',
        async () => {
          const error = await asLatencyRefusal({ endpoints });
          expect(error.message).toContain(
            'fix: latency.p99=max5s admits fast, the best host seen (reported p99 5.0s); or drop the word',
          );
          expect(error.message).not.toContain('reports no latency');
        },
      );
    });
  });

  given(
    '[case2] an uptime word reads both the 5-min and 30-min windows',
    () => {
      const genUptimeEndpoint = (input: {
        tag: string;
        uptimePct: OpenRouterEndpoint['uptimePct'];
      }) =>
        genEndpoint({
          tag: input.tag,
          promptPerMillion: 0.1,
          completionPerMillion: 0.1,
          tps: 80,
          params: [],
          uptimePct: input.uptimePct,
        });
      const endpoints = [
        genUptimeEndpoint({
          tag: 'steady',
          uptimePct: { last5m: 99, last30m: 99.5 },
        }),
        genUptimeEndpoint({
          tag: 'dip5m',
          uptimePct: { last5m: 90, last30m: 99 },
        }),
        genUptimeEndpoint({
          tag: 'dip30m',
          uptimePct: { last5m: 99, last30m: 95 },
        }),
        genUptimeEndpoint({
          tag: 'unmeasured',
          uptimePct: { last5m: null, last30m: 99 },
        }),
      ];
      when('[t0] the slug writes uptime=min98pct', () => {
        const result = getAllQualifiedEndpoints({
          tokensThoughtBudget: null,
          model: MODEL,
          hostViews: {},
          hostReads: {},
          tagsJsonIgnored: [],
          endpoints,
          filters: { ...FILTERS_BARE, uptimeMinPct: 98 },
          paramsRequired: [],
          tokens: { input: 1000 },
        });
        then('only the host over the bound in both windows qualifies', () => {
          expect(result.qualified.map((e) => e.tag)).toEqual(['steady']);
        });
        then('each other host fails the uptime word', () => {
          const failedOf = (tag: string) =>
            result.verdicts.find((v) => v.endpoint.tag === tag)?.failed;
          ['dip5m', 'dip30m', 'unmeasured'].forEach((tag) =>
            expect(failedOf(tag)).toEqual('uptime>=98pct (reported 5m · 30m)'),
          );
        });
      });
    },
  );

  given(
    '[case3] a speed.p90 word reads observed calls once there are enough',
    () => {
      const endpointHost = genEndpoint({
        tag: 'host',
        promptPerMillion: 0.01,
        completionPerMillion: 0.01,
        tps: 80,
        params: [],
      });
      const endpointBackup = genEndpoint({
        tag: 'backup',
        promptPerMillion: 0.2,
        completionPerMillion: 0.2,
        tps: 80,
        params: [],
      });
      const filters: SupplyFilters = {
        ...FILTERS_BARE,
        speedTailMinTps: { p75: null, p90: 50, p99: null },
      };
      const PROMISE =
        'speed.p90>=50tps (observed, else reported p50 under 10 calls)';
      const asResult = (speedsTps: number[]) =>
        getAllQualifiedEndpoints({
          tokensThoughtBudget: null,
          model: MODEL,
          hostViews: { host: genView({ speedsTps }) },
          hostReads: {},
          tagsJsonIgnored: [],
          endpoints: [endpointHost, endpointBackup],
          filters,
          paramsRequired: [],
          tokens: { input: 1000 },
        });
      // .why = case=3 and case=19: a speed percentile that empties the set names the figure
      //        each host read and the bound that admits the best, by source
      when(
        '[t9] every host fails speed.p90, one on observed calls, one on the reported p50',
        () => {
          then(
            'the refusal names each figure and the pasteable bound, and matches snapshot',
            async () => {
              const error = await getError(async () =>
                getAllQualifiedEndpoints({
                  tokensThoughtBudget: null,
                  model: MODEL,
                  hostViews: {
                    host: genView({
                      speedsTps: [31, 33, 35, 36, 38, 40, 41, 44, 45, 47],
                    }),
                  },
                  hostReads: {},
                  tagsJsonIgnored: [],
                  endpoints: [
                    endpointHost,
                    { ...endpointBackup, throughputTps: 42.6 },
                  ],
                  filters,
                  paramsRequired: [],
                  tokens: { input: 1000 },
                }),
              );
              expect(error.message).toContain(
                'speed.p90>=50tps (observed 33tps over 10 calls)',
              );
              expect(error.message).toContain(
                'speed.p90>=50tps (reported p50 42.6tps, 0 calls)',
              );
              expect(error.message).toContain(
                'fix: speed.p90=min42tps admits backup, the best host seen (reported p50 42.6tps, 0 calls); or drop the word',
              );
              expect(error.message).toMatchSnapshot();
            },
          );
        },
      );
      when('[t0] the host has 9 slow observed calls', () => {
        const result = asResult([20, 20, 20, 20, 20, 20, 20, 20, 20]);
        then('the reported p50 stands in, and the host qualifies', () => {
          expect(result.qualified[0]?.tag).toEqual('host');
        });
      });
      when('[t1] the host has 10 calls whose 10th percentile is slow', () => {
        const result = asResult([10, 20, 60, 60, 60, 60, 60, 60, 60, 60]);
        then('the observed slow end fails the word', () => {
          expect(
            result.verdicts.find((v) => v.endpoint.tag === 'host')?.failed,
          ).toEqual('speed.p90>=50tps (observed 20tps over 10 calls)');
          expect(result.qualified.map((e) => e.tag)).toEqual(['backup']);
        });
        then('the funnel step keeps the rule label', () => {
          expect(result.funnel.map((step) => step.promise)).toEqual([
            'all endpoints',
            PROMISE,
          ]);
        });
      });
      when('[t3] a host with 3 observed calls reports a slow p50', () => {
        const result = getAllQualifiedEndpoints({
          tokensThoughtBudget: null,
          model: MODEL,
          hostViews: { host: genView({ speedsTps: [70, 70, 70] }) },
          hostReads: {},
          tagsJsonIgnored: [],
          endpoints: [{ ...endpointHost, throughputTps: 42 }, endpointBackup],
          filters,
          paramsRequired: [],
          tokens: { input: 1000 },
        });
        then(
          'its verdict names the reported p50 it read, and the call count',
          () => {
            expect(
              result.verdicts.find((v) => v.endpoint.tag === 'host')?.failed,
            ).toEqual('speed.p90>=50tps (reported p50 42tps, 3 calls)');
            expect(result.qualified.map((e) => e.tag)).toEqual(['backup']);
          },
        );
      });
      when('[t4] a host with no observed calls reports no p50', () => {
        const result = getAllQualifiedEndpoints({
          tokensThoughtBudget: null,
          model: MODEL,
          hostViews: {},
          hostReads: {},
          tagsJsonIgnored: [],
          endpoints: [{ ...endpointHost, throughputTps: null }, endpointBackup],
          filters,
          paramsRequired: [],
          tokens: { input: 1000 },
        });
        then('its verdict names the absent figure', () => {
          expect(
            result.verdicts.find((v) => v.endpoint.tag === 'host')?.failed,
          ).toEqual('speed.p90>=50tps (reported p50 —, 0 calls)');
        });
      });
      when('[t2] the host has 10 calls whose 10th percentile is fast', () => {
        const result = asResult([55, 60, 60, 60, 60, 60, 60, 60, 60, 60]);
        then('the observed slow end keeps the word', () => {
          expect(
            result.verdicts.find((v) => v.endpoint.tag === 'host')?.failed,
          ).toBeNull();
          expect(result.qualified[0]?.tag).toEqual('host');
        });
      });
    },
  );

  given('[case4] a host with two bad calls inside 15 min', () => {
    when('[t0] another host is clean', () => {
      const result = getAllQualifiedEndpoints({
        tokensThoughtBudget: null,
        model: MODEL,
        hostViews: { relace: genView({ badWithinWindow: 2, badDecayed: 2 }) },
        hostReads: {},
        tagsJsonIgnored: [],
        endpoints: [endpointInputCheap, endpointOutputCheap],
        filters: FILTERS_FLOOR,
        paramsRequired: [],
        tokens: { input: 1000 },
      });
      const relace = () =>
        result.verdicts.find((v) => v.endpoint.tag === 'relace');
      then('the host sits the ask out', () => {
        expect(result.qualified.map((e) => e.tag)).toEqual(['dekallm']);
        expect(result.skipsLifted).toEqual(false);
      });
      then('its verdict names the record skip, and it failed no word', () => {
        expect(relace()?.failed).toBeNull();
        expect(relace()?.skipped).toEqual(
          'skip: record (observed 2 bad calls in 15 min)',
        );
      });
    });
    when('[t1] one bad call is all it has', () => {
      const result = getAllQualifiedEndpoints({
        tokensThoughtBudget: null,
        model: MODEL,
        hostViews: { relace: genView({ badWithinWindow: 1, badDecayed: 1 }) },
        hostReads: {},
        tagsJsonIgnored: [],
        endpoints: [endpointInputCheap, endpointOutputCheap],
        filters: FILTERS_FLOOR,
        paramsRequired: [],
        tokens: { input: 1000 },
      });
      then('a blip skips naught', () => {
        expect(result.qualified.map((e) => e.tag)).toContain('relace');
      });
    });
  });

  given('[case5] a host whose reported p50 slid under its recent high', () => {
    const at = asIsoTimeStamp('2026-12-25T12:00:00.000Z');
    const asResult = (throughputTps: number) =>
      getAllQualifiedEndpoints({
        tokensThoughtBudget: null,
        model: MODEL,
        hostViews: {},
        hostReads: { relace: [{ at, throughputTps: 100 }] },
        tagsJsonIgnored: [],
        endpoints: [
          { ...endpointInputCheap, throughputTps },
          endpointOutputCheap,
        ],
        filters: FILTERS_FLOOR,
        paramsRequired: [],
        tokens: { input: 1000 },
      });
    when('[t0] the p50 fell 15%', () => {
      const result = asResult(85);
      then('the host sits the ask out, and names the slide', () => {
        expect(result.qualified.map((e) => e.tag)).toEqual(['dekallm']);
        expect(
          result.verdicts.find((v) => v.endpoint.tag === 'relace')?.skipped,
        ).toEqual('skip: slide (reported p50 100 → 85, −15%)');
      });
    });
    when('[t1] the p50 fell 7%', () => {
      const result = asResult(93);
      then('a healthy wobble skips naught', () => {
        expect(result.qualified[0]?.tag).toEqual('relace');
      });
    });
  });

  given('[case6] every qualified host would sit out', () => {
    when('[t0] both hosts carry a bad record', () => {
      const result = getAllQualifiedEndpoints({
        tokensThoughtBudget: null,
        model: MODEL,
        hostViews: {
          relace: genView({ badWithinWindow: 2 }),
          dekallm: genView({ badWithinWindow: 3 }),
        },
        hostReads: {},
        tagsJsonIgnored: [],
        endpoints: [endpointInputCheap, endpointOutputCheap],
        filters: FILTERS_FLOOR,
        paramsRequired: [],
        tokens: { input: 1000 },
      });
      then('the skips lift, and every host returns in rank', () => {
        expect(result.skipsLifted).toEqual(true);
        expect(result.qualified.map((e) => e.tag)).toEqual([
          'relace',
          'dekallm',
        ]);
      });
    });
  });

  given(
    '[case7] the rank reads expected cost, input price × bad-call share',
    () => {
      when('[t0] a host with one bad call is far cheaper', () => {
        const result = getAllQualifiedEndpoints({
          tokensThoughtBudget: null,
          model: MODEL,
          hostViews: { relace: genView({ badWithinWindow: 1, badDecayed: 1 }) },
          hostReads: {},
          tagsJsonIgnored: [],
          endpoints: [endpointOutputCheap, endpointInputCheap],
          filters: FILTERS_FLOOR,
          paramsRequired: [],
          tokens: { input: 1000 },
        });
        then('it still heads the rank', () => {
          expect(result.qualified.map((e) => e.tag)).toEqual([
            'relace',
            'dekallm',
          ]);
        });
        then('its expected cost carries the share: 1 + 1 ÷ (1 + 0 + 2)', () => {
          const relace = result.verdicts.find(
            (v) => v.endpoint.tag === 'relace',
          );
          expect(relace?.expectedUsd).toBeCloseTo(
            (relace?.estUsd ?? 0) * (4 / 3),
          );
        });
      });
      when('[t1] a host with one bad call is only a little cheaper', () => {
        const endpointBlip = genEndpoint({
          tag: 'blip',
          promptPerMillion: 0.1,
          completionPerMillion: 0.1,
          tps: 80,
          params: [],
        });
        const endpointClean = genEndpoint({
          tag: 'clean',
          promptPerMillion: 0.12,
          completionPerMillion: 0.12,
          tps: 80,
          params: [],
        });
        const result = getAllQualifiedEndpoints({
          tokensThoughtBudget: null,
          model: MODEL,
          hostViews: { blip: genView({ badWithinWindow: 1, badDecayed: 1 }) },
          hostReads: {},
          tagsJsonIgnored: [],
          endpoints: [endpointBlip, endpointClean],
          filters: FILTERS_FLOOR,
          paramsRequired: [],
          tokens: { input: 1000 },
        });
        then('the clean host heads, since its expected cost is lower', () => {
          expect(result.qualified.map((e) => e.tag)).toEqual(['clean', 'blip']);
        });
      });
    },
  );
});
