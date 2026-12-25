import { ConstraintError } from 'helpful-errors';

import { SUPPLY_SORTS, type SupplySort } from '../../domain.objects/SupplySort';

/**
 * .what = a percentile a bound word may name
 * .why = openrouter reports these four; any other is refused at parse
 */
export const SUPPLY_PERCENTILES = ['p50', 'p75', 'p90', 'p99'] as const;
export type SupplyPercentile = (typeof SUPPLY_PERCENTILES)[number];

/**
 * .what = the speed percentiles a `speed.pN` word may name past the median
 * .why = the median is the bare `speed` word; the tail words read our own calls
 */
export type SupplySpeedTailPercentile = Exclude<SupplyPercentile, 'p50'>;

/**
 * .what = the supply promises a caller wrote in a slug's filter segment
 * .why = each word narrows which openrouter endpoints may serve the ask
 *
 * .note = each field is null when the caller did not write that word
 * .note = `speedMinTps` is the median (bare `speed`, `speed.min`, `speed.p50`);
 *         `speedTailMinTps` holds the tail words, read from our own calls (F24)
 * .note = `latencyMaxSec.p99` is the bare `latency` word (F2)
 */
export type SupplyFilters = {
  floor: boolean;
  speedMinTps: number | null;
  speedTailMinTps: Record<SupplySpeedTailPercentile, number | null>;
  latencyMaxSec: Record<SupplyPercentile, number | null>;
  uptimeMinPct: number | null;
  region: 'usa' | null;
  precision: SupplyPrecision | null;
  privacy: 'full' | null;
  priceMaxUsdPerMillion: number | null;
  sort: SupplySort | null; // the order hosts are tried in; null = cheapest input first
};

export const SUPPLY_PRECISIONS = [
  'int4',
  'int8',
  'fp4',
  'fp6',
  'fp8',
  'fp16',
  'bf16',
  'fp32',
] as const;
export type SupplyPrecision = (typeof SUPPLY_PRECISIONS)[number];

/**
 * .what = the filter segment a slug with no filters of its own is supplied by
 * .why = a bare slug takes our walk, never openrouter's balancer: the cheapest
 *        endpoint whose calls stream at ≥ 50 tok/s on 90% of asks, starts within
 *        5s on 90%, has served 98% of requests over 5 and 30 min, and retains
 *        no data
 *
 * .note = a slug that writes its own promises replaces these whole; a segment of
 *         `sort` alone is parsed after them, so it orders hosts within them
 */
export const SUPPLY_FILTERS_DEFAULT_SEGMENT =
  'floor&speed.p90=min50tps&latency.p90=max5s&uptime=min98pct&privacy=full';

const VALID_WORDS = [
  'floor',
  'speed=min{N}tps · speed.min={N}tps · speed.p50=min{N}tps',
  'speed.p75|p90|p99=min{N}tps',
  'latency=max{N}s (p99) · latency.p50|p75|p90|p99=max{N}s',
  'uptime=min{N}pct',
  'region=usa',
  `precision=${SUPPLY_PRECISIONS.join('|')}`,
  'privacy=full',
  'price.max={N}usd/M',
  `sort=${SUPPLY_SORTS.join('|')}   (latency: only without floor)`,
];

/**
 * .what = refuses one filter word with the valid set named
 * .why = a typo in a filter would bill a wrong host; name the fix
 */
const failOnWord = (
  input: { word: string; why: string },
  options?: { fix: string[] },
): never => {
  throw new ConstraintError(
    [
      `invalid openrouter supply filter '${input.word}': ${input.why}`,
      ...(options ? ['', ...options.fix] : []),
      '',
      `valid words, joined by '&' in any order:`,
      ...VALID_WORDS.map((word) => `  - ${word}`),
    ].join('\n'),
    { word: input.word },
  );
};

/**
 * .what = the key a written key reads as
 * .why = one sense, several spellings: `speed`, `speed.min`, `speed.p50` read
 *        as `speed`; `latency` reads as `latency.p99`. so a word written twice
 *        under two spellings is caught as one key twice
 */
const asFilterKeyRead = (input: { keyWritten: string }): string => {
  if (input.keyWritten === 'speed.min' || input.keyWritten === 'speed.p50')
    return 'speed';
  if (input.keyWritten === 'latency') return 'latency.p99';
  return input.keyWritten;
};

/**
 * .what = one filter word, split at its `=`: the key as written, the key as read, the value
 * .why = several spellings share one key; a word with a second `=` is
 *        malformed, so its count is kept
 */
const asFilterWordParts = (input: {
  word: string;
}): {
  keyWritten: string;
  key: string;
  value: string | undefined;
  equalsCount: number;
} => {
  const equalsAt = input.word.indexOf('=');
  const keyWritten =
    equalsAt === -1 ? input.word : input.word.slice(0, equalsAt);
  return {
    keyWritten,
    key: asFilterKeyRead({ keyWritten }),
    value: equalsAt === -1 ? undefined : input.word.slice(equalsAt + 1),
    equalsCount: input.word.split('=').length - 1,
  };
};

/**
 * .what = a literal string, escaped for use inside a RegExp
 * .why = a prefix or suffix like `usd/M` must match as written, never as pattern
 */
const asRegexLiteral = (input: { text: string }): string =>
  input.text.replace(/[.*+?^${}()|[\]\\/]/g, (char) => `\\${char}`);

/**
 * .what = reads a number with a fixed prefix and suffix, e.g. `min50tps`
 * .why = speed, latency, uptime, and price bounds share this shape
 */
const asNumberBetween = (input: {
  word: string;
  value: string;
  prefix: string;
  suffix: string;
}): number => {
  // match `{prefix}{N}{suffix}`, N an integer or decimal
  const pattern = new RegExp(
    `^${asRegexLiteral({ text: input.prefix })}(\\d+(?:\\.\\d+)?)${asRegexLiteral({ text: input.suffix })}$`,
  );
  const found = pattern.exec(input.value)?.[1];
  if (!found)
    return failOnWord({
      word: input.word,
      why: `expected ${input.prefix}{N}${input.suffix}`,
    });
  return Number(found);
};

/**
 * .what = the percentile a `speed.pN` or `latency.pN` key names, or null
 * .why = an unknown percentile (`latency.p95`) is refused with the four named;
 *        a dot-max form (`latency.max`) is refused as such
 */
const asKeyPercentile = (input: {
  word: string;
  key: string;
  measure: 'speed' | 'latency';
}): SupplyPercentile | null => {
  if (!input.key.startsWith(`${input.measure}.`)) return null;
  const suffix = input.key.slice(input.measure.length + 1);
  if (suffix === 'max' || suffix === 'min')
    return failOnWord({
      word: input.word,
      why: `the bound sits in the value, never the key: write ${input.measure}=${input.measure === 'latency' ? 'max{N}s' : 'min{N}tps'}`,
    });
  const percentile = SUPPLY_PERCENTILES.find((p) => p === suffix);
  if (!percentile)
    return failOnWord({
      word: input.word,
      why: `unknown percentile '${suffix}'; expected ${SUPPLY_PERCENTILES.join(' · ')}`,
    });
  return percentile;
};

/**
 * .what = the filters of a segment that writes no word
 * .why = the seed every parse starts from, and the one shape "no promise" is
 *        compared to; a new field fails to compile here until it is named
 */
export const SUPPLY_FILTERS_NONE: SupplyFilters = {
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

/**
 * .what = reads one word onto the filters
 * .why = each key has one sense; a value of the wrong shape is refused with it
 */
const asFiltersWithWord = (input: {
  filters: SupplyFilters;
  word: string;
}): SupplyFilters => {
  const { filters: acc, word } = input;
  const { keyWritten, key, value, equalsCount } = asFilterWordParts({ word });
  if (equalsCount > 1) return failOnWord({ word, why: "more than one '='" });

  // floor carries no value
  if (key === 'floor' && value === undefined) return { ...acc, floor: true };

  // a word with a known measure prefix names its percentile, or is refused
  const isSpeedKey = key === 'speed' || key.startsWith('speed.');
  const isLatencyKey = key.startsWith('latency.');
  const isKnownKey =
    isSpeedKey ||
    isLatencyKey ||
    [
      'floor',
      'uptime',
      'region',
      'precision',
      'privacy',
      'price.max',
      'sort',
    ].includes(key);
  if (!isKnownKey) return failOnWord({ word, why: 'unknown word' });
  if (value === undefined || value === '')
    return failOnWord({ word, why: 'absent value' });

  // the median speed: three spellings of one sense
  if (key === 'speed')
    return {
      ...acc,
      speedMinTps: asNumberBetween({
        word,
        value,
        prefix: keyWritten === 'speed.min' ? '' : 'min',
        suffix: 'tps',
      }),
    };

  // a speed tail word reads our own calls (F24)
  if (isSpeedKey) {
    const percentile = asKeyPercentile({ word, key, measure: 'speed' });
    if (percentile === null || percentile === 'p50')
      return failOnWord({ word, why: 'unknown word' });
    return {
      ...acc,
      speedTailMinTps: {
        ...acc.speedTailMinTps,
        [percentile]: asNumberBetween({
          word,
          value,
          prefix: 'min',
          suffix: 'tps',
        }),
      },
    };
  }

  // a latency word bounds time to first token at a percentile
  if (isLatencyKey) {
    const percentile = asKeyPercentile({ word, key, measure: 'latency' });
    if (percentile === null) return failOnWord({ word, why: 'unknown word' });
    return {
      ...acc,
      latencyMaxSec: {
        ...acc.latencyMaxSec,
        [percentile]: asNumberBetween({
          word,
          value,
          prefix: 'max',
          suffix: 's',
        }),
      },
    };
  }

  if (key === 'uptime')
    return {
      ...acc,
      uptimeMinPct: asNumberBetween({
        word,
        value,
        prefix: 'min',
        suffix: 'pct',
      }),
    };
  if (key === 'region' && value === 'usa') return { ...acc, region: 'usa' };
  if (key === 'privacy' && value === 'full') return { ...acc, privacy: 'full' };
  if (key === 'precision') {
    const precision = SUPPLY_PRECISIONS.find((p) => p === value);
    if (!precision) return failOnWord({ word, why: 'unknown precision' });
    return { ...acc, precision };
  }
  if (key === 'sort') {
    const sort = SUPPLY_SORTS.find((s) => s === value);
    if (!sort) return failOnWord({ word, why: 'unknown sort' });
    return { ...acc, sort };
  }
  if (key === 'price.max')
    return {
      ...acc,
      priceMaxUsdPerMillion: asNumberBetween({
        word,
        value,
        prefix: '',
        suffix: 'usd/M',
      }),
    };
  return failOnWord({ word, why: 'unknown word or value' });
};

/**
 * .what = parses a slug's filter segment into supply promises
 * .why = the slug carries which hosts may supply the ask; a malformed
 *        word is refused here, before any network call
 *
 * .note = `speed=min50tps`, `speed.min=50tps`, and `speed.p50=min50tps` are
 *         three spellings of one sense; so are `latency=…` and `latency.p99=…`
 *
 * .example
 *   asSupplyFilters({ segment: 'floor&latency=max21s&privacy=full' })
 *   // { floor: true, latencyMaxSec: { p99: 21, ... }, privacy: 'full', ... }
 */
export const asSupplyFilters = (input: { segment: string }): SupplyFilters => {
  // split into words; an empty word is a stray '&'
  const words = input.segment.split('&');
  if (words.some((word) => word.length === 0))
    return failOnWord({ word: input.segment, why: "empty word (stray '&')" });

  // each key may appear once; spellings of one sense share one key
  const keys = words.map((word) => asFilterWordParts({ word }).key);
  const keyTwice = keys.find((key, index) => keys.indexOf(key) !== index);
  if (keyTwice)
    return failOnWord({
      word: input.segment,
      why: `'${keyTwice}' written twice`,
    });

  // read each word onto its promise
  const filters = words.reduce<SupplyFilters>(
    (acc, word) => asFiltersWithWord({ filters: acc, word }),
    SUPPLY_FILTERS_NONE,
  );

  // the floor walk orders hosts by cost or by throughput, never by latency
  if (filters.floor && filters.sort === 'latency')
    return failOnWord(
      {
        word: 'sort=latency',
        why: 'the floor walk cannot order by latency',
      },
      {
        fix: [
          'fix: let openrouter order by latency, with no floor —',
          '  …/privacy=full&sort=latency   (a sort word alone keeps the default floor, so name a filter word)',
          'or keep the floor, ordered by throughput —',
          '  …/floor&sort=throughput',
          'or bound the first token, which the floor checks per host —',
          '  …/floor&latency=max10s',
        ],
      },
    );
  return filters;
};

/**
 * .what = the speed floor the live crawl clock halves: the slowest speed word
 * .why = the crawl clock cancels under half the slug's slowest speed floor (F19);
 *        a slug with no speed word has no crawl clock
 */
export const asSpeedFloorTps = (input: {
  filters: SupplyFilters;
}): number | null => {
  const floors = [
    input.filters.speedMinTps,
    ...Object.values(input.filters.speedTailMinTps),
  ].filter((tps): tps is number => tps !== null);
  return floors.length ? Math.min(...floors) : null;
};
