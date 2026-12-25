import { ConstraintError } from 'helpful-errors';
import { getError } from 'test-fns';

import {
  asSpeedFloorTps,
  asSupplyFilters,
  SUPPLY_FILTERS_DEFAULT_SEGMENT,
} from './asSupplyFilters';

const NONE = {
  floor: false,
  speedMinTps: null,
  speedTailMinTps: { p75: null, p90: null, p99: null },
  latencyMaxSec: { p50: null, p75: null, p90: null, p99: null },
  uptimeMinPct: null,
  region: null,
  precision: null,
  privacy: null,
  priceMaxUsdPerMillion: null,
  sort: null,
};

const TEST_CASES_VALID = [
  {
    description: 'floor alone',
    given: { segment: 'floor' },
    expect: { ...NONE, floor: true },
  },
  {
    description: 'speed=min50tps form',
    given: { segment: 'floor&speed=min50tps' },
    expect: { ...NONE, floor: true, speedMinTps: 50 },
  },
  {
    description: 'speed.min=50tps form, same sense',
    given: { segment: 'floor&speed.min=50tps' },
    expect: { ...NONE, floor: true, speedMinTps: 50 },
  },
  {
    description: 'speed.p50=min50tps form, same sense',
    given: { segment: 'floor&speed.p50=min50tps' },
    expect: { ...NONE, floor: true, speedMinTps: 50 },
  },
  {
    description: 'a speed tail word beside the median',
    given: { segment: 'speed=min50tps&speed.p90=min40tps' },
    expect: {
      ...NONE,
      speedMinTps: 50,
      speedTailMinTps: { p75: null, p90: 40, p99: null },
    },
  },
  {
    description: 'the bare latency word reads p99',
    given: { segment: 'latency=max21s' },
    expect: {
      ...NONE,
      latencyMaxSec: { p50: null, p75: null, p90: null, p99: 21 },
    },
  },
  {
    description: 'one latency word per percentile',
    given: { segment: 'latency.p50=max2s&latency.p99=max21s' },
    expect: {
      ...NONE,
      latencyMaxSec: { p50: 2, p75: null, p90: null, p99: 21 },
    },
  },
  {
    description: 'uptime in percent',
    given: { segment: 'uptime=min98pct' },
    expect: { ...NONE, uptimeMinPct: 98 },
  },
  {
    description: 'the default segment',
    given: { segment: SUPPLY_FILTERS_DEFAULT_SEGMENT },
    expect: {
      ...NONE,
      floor: true,
      speedTailMinTps: { p75: null, p90: 50, p99: null },
      latencyMaxSec: { p50: null, p75: null, p90: null, p99: 21 },
      uptimeMinPct: 98,
      privacy: 'full',
    },
  },
  {
    description: 'the wish composite, any order',
    given: { segment: 'precision=fp8&region=usa&speed=min50tps&floor' },
    expect: {
      ...NONE,
      floor: true,
      speedMinTps: 50,
      region: 'usa',
      precision: 'fp8',
    },
  },
  {
    description: 'price.max with a decimal',
    given: { segment: 'price.max=0.5usd/M' },
    expect: { ...NONE, priceMaxUsdPerMillion: 0.5 },
  },
  {
    description: 'sort=throughput on the reviewer floor (case=4)',
    given: { segment: 'floor&speed=min50tps&privacy=full&sort=throughput' },
    expect: {
      ...NONE,
      floor: true,
      speedMinTps: 50,
      privacy: 'full',
      sort: 'throughput',
    },
  },
  {
    description: 'sort=price under floor',
    given: { segment: 'floor&sort=price' },
    expect: { ...NONE, floor: true, sort: 'price' },
  },
  {
    description: 'sort=latency with no floor word',
    given: { segment: 'privacy=full&sort=latency' },
    expect: { ...NONE, privacy: 'full', sort: 'latency' },
  },
];

const TEST_CASES_INVALID = [
  { description: 'unknown word', given: { segment: 'cheap' } },
  { description: 'stray &', given: { segment: 'floor&' } },
  {
    description: 'both speed forms at once',
    given: { segment: 'speed=min50tps&speed.min=50tps' },
  },
  {
    description: 'the median twice, bare and p50',
    given: { segment: 'speed=min50tps&speed.p50=min40tps' },
  },
  {
    description: 'latency p99 twice, bare and named',
    given: { segment: 'latency=max21s&latency.p99=max30s' },
  },
  { description: 'speed without unit', given: { segment: 'speed=min50' } },
  {
    description: 'speed.min with the min prefix',
    given: { segment: 'speed.min=min50tps' },
  },
  { description: 'latency as a floor', given: { segment: 'latency=min5s' } },
  {
    description: 'a speed tail word as a ceiling',
    given: { segment: 'speed.p90=max30tps' },
  },
  { description: 'uptime as a ceiling', given: { segment: 'uptime=max98pct' } },
  {
    description: 'an unknown latency percentile',
    given: { segment: 'latency.p95=max10s' },
  },
  {
    description: 'an unknown speed percentile',
    given: { segment: 'speed.p95=min30tps' },
  },
  {
    description: 'a dot-max latency form',
    given: { segment: 'latency.max=10s' },
  },
  { description: 'region other than usa', given: { segment: 'region=eu' } },
  {
    description: 'privacy other than full',
    given: { segment: 'privacy=some' },
  },
  { description: 'unknown precision', given: { segment: 'precision=fp9' } },
  { description: 'floor with a value', given: { segment: 'floor=yes' } },
  { description: 'unknown sort', given: { segment: 'sort=fastest' } },
  {
    description: 'sort=latency under floor',
    given: { segment: 'floor&sort=latency' },
  },
];

describe('asSupplyFilters', () => {
  TEST_CASES_VALID.map((thisCase) =>
    test(`parses: ${thisCase.description}`, () => {
      expect(asSupplyFilters(thisCase.given)).toEqual(thisCase.expect);
    }),
  );

  TEST_CASES_INVALID.map((thisCase) =>
    test(`refuses: ${thisCase.description}`, async () => {
      const error = await getError(async () => asSupplyFilters(thisCase.given));
      expect(error).toBeInstanceOf(ConstraintError);
      expect(error.message).toContain('valid words');
      expect(error.message).toMatchSnapshot();
    }),
  );

  // .why = a word the grammar does not know must read as unknown, never as
  //        "absent value" — that would send the human to add a value to it
  test('names a word it does not know as unknown, beside known words', async () => {
    const error = await getError(async () =>
      asSupplyFilters({ segment: 'floor&cheap' }),
    );
    expect(error.message).toContain(
      "invalid openrouter supply filter 'cheap': unknown word",
    );
  });

  test('names the four percentiles when one is unknown', async () => {
    const error = await getError(async () =>
      asSupplyFilters({ segment: 'latency.p95=max10s' }),
    );
    expect(error.message).toContain('p50 · p75 · p90 · p99');
  });
});

describe('asSpeedFloorTps', () => {
  test('reads the slowest speed word', () => {
    expect(
      asSpeedFloorTps({
        filters: asSupplyFilters({
          segment: 'speed=min50tps&speed.p90=min40tps',
        }),
      }),
    ).toEqual(40);
  });
  test('reads null where no speed word is written', () => {
    expect(
      asSpeedFloorTps({ filters: asSupplyFilters({ segment: 'floor' }) }),
    ).toEqual(null);
  });
});
