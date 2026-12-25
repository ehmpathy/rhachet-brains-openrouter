import { ConstraintError } from 'helpful-errors';

import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { asSupplyFilters } from './asSupplyFilters';
import { getOneNoQualifiedEndpointError } from './getOneNoQualifiedEndpointError';

const genEndpoint = (input: {
  tag: string;
  pricePerMillion: number;
}): OpenRouterEndpoint => ({
  providerName: input.tag,
  tag: input.tag,
  quantization: 'fp8',
  supportedParameters: [],
  pricePromptUsdPerToken: input.pricePerMillion / 1e6,
  priceCompletionUsdPerToken: input.pricePerMillion / 1e6,
  throughputTps: 90,
  maxCompletionTokens: null,
  latency: {
    p50: { milliseconds: 800 },
    p75: { milliseconds: 1200 },
    p90: { milliseconds: 2000 },
    p99: { milliseconds: 5000 },
  },
  uptimePct: { last5m: 99.5, last30m: 99.8 },
  zdr: false,
});

const VERDICTS = [
  {
    endpoint: genEndpoint({ tag: 'cheap', pricePerMillion: 0.1 }),
    failed: 'privacy=full (zdr list)',
  },
  {
    endpoint: genEndpoint({ tag: 'dear', pricePerMillion: Number.NaN }),
    failed: 'privacy=full (zdr list)',
  },
];

const FUNNEL = [
  { promise: 'all endpoints', left: 2 },
  { promise: 'privacy=full (zdr list)', left: 0 },
];

describe('getOneNoQualifiedEndpointError', () => {
  const TEST_CASES = [
    {
      description: 'with no sort, the table heading reads cheapest first',
      given: { segment: 'privacy=full' },
      expect: { heading: 'cheapest input rate first' },
    },
    {
      description:
        'under sort=throughput, the table heading reads fastest first',
      given: { segment: 'privacy=full&sort=throughput' },
      expect: { heading: 'fastest first' },
    },
  ];

  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      const error = getOneNoQualifiedEndpointError({
        model: 'deepseek/deepseek-v4.1-flash',
        filters: asSupplyFilters({ segment: thisCase.given.segment }),
        funnel: FUNNEL,
        verdicts: VERDICTS,
        fix: 'fix: drop or loosen the promise where the count reaches 0',
      });
      expect(error).toBeInstanceOf(ConstraintError);
      expect(error.message).toContain(thisCase.expect.heading);
      expect(error.message).toContain('  0 ← privacy=full (zdr list)');
      expect(error.message).toContain('no rate');
      expect(error.message).toMatchSnapshot();
    }),
  );

  // .why = issue #11: a latency refusal names the fastest host seen, at the bound's own percentile
  const VERDICTS_BY_LATENCY = [
    { tag: 'slow', p90: 9_000 },
    { tag: 'quick', p90: 6_200 },
    { tag: 'unmeasured', p90: null },
  ].map((host) => ({
    endpoint: {
      ...genEndpoint({ tag: host.tag, pricePerMillion: 0.1 }),
      latency: {
        p50: { milliseconds: 400 },
        p75: { milliseconds: 900 },
        p90: host.p90 === null ? null : { milliseconds: host.p90 },
        p99: { milliseconds: 12_000 },
      },
    },
    failed: 'latency.p90<=5s (reported)',
  }));
  const FUNNEL_LATENCY = [
    { promise: 'all endpoints', left: 3 },
    { promise: 'latency.p90<=5s (reported)', left: 0 },
  ];

  test('a latency refusal names the fastest first token seen, at the percentile the slug bounds', () => {
    const error = getOneNoQualifiedEndpointError({
      model: 'deepseek/deepseek-v4.1-flash',
      filters: asSupplyFilters({ segment: 'floor&latency.p90=max5s' }),
      funnel: FUNNEL_LATENCY,
      verdicts: VERDICTS_BY_LATENCY,
      fix: 'fix: raise the latency bound where the count reaches 0, or drop it',
    });
    expect(error.message).toContain(
      'fastest first token seen: quick, p90 6.2s (reported)',
    );
    expect(error.message).toContain('ttft p90 9.0s p99 12.0s');
    expect(error.message).toMatchSnapshot();
  });

  test('a refusal with no latency word judges the fastest by p50', () => {
    const error = getOneNoQualifiedEndpointError({
      model: 'deepseek/deepseek-v4.1-flash',
      filters: asSupplyFilters({ segment: 'privacy=full' }),
      funnel: FUNNEL,
      verdicts: VERDICTS,
      fix: 'fix: drop or loosen the promise where the count reaches 0',
    });
    expect(error.message).toContain(
      'fastest first token seen: cheap, p50 0.8s (reported)',
    );
  });

  test('a refusal where no host reports a latency names no fastest host', () => {
    const error = getOneNoQualifiedEndpointError({
      model: 'deepseek/deepseek-v4.1-flash',
      filters: asSupplyFilters({ segment: 'floor&latency.p90=max5s' }),
      funnel: FUNNEL_LATENCY,
      verdicts: VERDICTS_BY_LATENCY.filter(
        (v) => v.endpoint.tag === 'unmeasured',
      ),
      fix: 'fix: raise the latency bound where the count reaches 0, or drop it',
    });
    expect(error.message).not.toContain('fastest first token seen');
  });
});
