import { asBoundFix } from './asBoundFix';

const TEST_CASES: {
  description: string;
  given: Parameters<typeof asBoundFix>[0];
  expect: { output: string };
}[] = [
  {
    description:
      'a latency bound rounds up to a tenth, so the fastest host still passes',
    given: {
      word: 'latency.p99',
      direction: 'max',
      unit: 's',
      best: { tag: 'together', value: 2.521, figure: 'reported p99 2.5s' },
    },
    expect: {
      output:
        'fix: latency.p99=max2.6s admits together, the best host seen (reported p99 2.5s); or drop the word',
    },
  },
  {
    description: 'a latency on an exact tenth stays put',
    given: {
      word: 'latency.p90',
      direction: 'max',
      unit: 's',
      best: { tag: 'wafer', value: 2.4, figure: 'reported p90 2.4s' },
    },
    expect: {
      output:
        'fix: latency.p90=max2.4s admits wafer, the best host seen (reported p90 2.4s); or drop the word',
    },
  },
  {
    description:
      'a speed bound rounds down to a whole tok/s, so the fastest host still passes',
    given: {
      word: 'speed',
      direction: 'min',
      unit: 'tps',
      best: { tag: 'alibaba', value: 149.7, figure: 'reported p50 149.7tps' },
    },
    expect: {
      output:
        'fix: speed=min149tps admits alibaba, the best host seen (reported p50 149.7tps); or drop the word',
    },
  },
  {
    description: 'a speed percentile word names its observed figure',
    given: {
      word: 'speed.p90',
      direction: 'min',
      unit: 'tps',
      best: {
        tag: 'phala',
        value: 101.2,
        figure: 'observed 101.2tps over 14 calls',
      },
    },
    expect: {
      output:
        'fix: speed.p90=min101tps admits phala, the best host seen (observed 101.2tps over 14 calls); or drop the word',
    },
  },
  {
    description: 'an uptime bound rounds down to a whole percent',
    given: {
      word: 'uptime',
      direction: 'min',
      unit: 'pct',
      best: {
        tag: 'deepinfra/fp8',
        value: 97.6,
        figure: 'reported 5m · 30m low 97.6%',
      },
    },
    expect: {
      output:
        'fix: uptime=min97pct admits deepinfra/fp8, the best host seen (reported 5m · 30m low 97.6%); or drop the word',
    },
  },
  {
    description: 'no host with a figure names the direction alone',
    given: { word: 'speed', direction: 'min', unit: 'tps', best: null },
    expect: {
      output: 'fix: lower the bound where the count reaches 0, or drop it',
    },
  },
];

describe('asBoundFix', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asBoundFix(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});
