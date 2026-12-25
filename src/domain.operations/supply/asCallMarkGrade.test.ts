import type { ObservedCall } from '../../domain.objects/ObservedCall';
import { asCallMarkGrade } from './asCallMarkGrade';

/**
 * .what = a healthy served call: fast, no long gap, a long reply
 * .why = each case varies one figure off this baseline
 */
const OBSERVED_HEALTHY: ObservedCall = {
  total: { milliseconds: 5_000 },
  firstToken: { milliseconds: 500 },
  speedTps: 80,
  widestGap: { milliseconds: 400 },
  outputTokensEst: 300,
};

const TEST_CASES: {
  description: string;
  given: Parameters<typeof asCallMarkGrade>[0];
  expect: { output: ReturnType<typeof asCallMarkGrade> };
}[] = [
  {
    description: 'a refusal leaves no mark',
    given: {
      attempt: { tag: 'a', outcome: 'refused', observed: null },
      speedFloorTps: 50,
    },
    expect: { output: 'none' },
  },
  {
    description: 'a throttle grades bad',
    given: {
      attempt: { tag: 'a', outcome: 'throttled', observed: null },
      speedFloorTps: null,
    },
    expect: { output: 'bad' },
  },
  {
    description: 'a crawl cancel grades bad',
    given: {
      attempt: { tag: 'a', outcome: 'crawl', observed: OBSERVED_HEALTHY },
      speedFloorTps: null,
    },
    expect: { output: 'bad' },
  },
  {
    description: 'a latent cancel grades bad',
    given: {
      attempt: { tag: 'a', outcome: 'latent', observed: OBSERVED_HEALTHY },
      speedFloorTps: null,
    },
    expect: { output: 'bad' },
  },
  {
    description: 'a stalled cancel grades bad',
    given: {
      attempt: { tag: 'a', outcome: 'stalled', observed: null },
      speedFloorTps: null,
    },
    expect: { output: 'bad' },
  },
  // .why = F25 rules the bad-call set; a fault outside it leaves no mark
  {
    description:
      'a prose reply leaves no mark; its own 7-day quarantine holds it',
    given: {
      attempt: { tag: 'a', outcome: 'prose', observed: OBSERVED_HEALTHY },
      speedFloorTps: null,
    },
    expect: { output: 'none' },
  },
  {
    description: 'a failed reply leaves no mark',
    given: {
      attempt: { tag: 'a', outcome: 'failed', observed: null },
      speedFloorTps: null,
    },
    expect: { output: 'none' },
  },
  {
    description: 'a cut body leaves no mark',
    given: {
      attempt: { tag: 'a', outcome: 'body-cut', observed: null },
      speedFloorTps: null,
    },
    expect: { output: 'none' },
  },
  {
    description: 'a served call with no observed figures grades good',
    given: {
      attempt: { tag: 'a', outcome: 'served', observed: null },
      speedFloorTps: 50,
    },
    expect: { output: 'good' },
  },
  {
    description: 'a served call with a gap over 3s grades bad',
    given: {
      attempt: {
        tag: 'a',
        outcome: 'served',
        observed: { ...OBSERVED_HEALTHY, widestGap: { milliseconds: 3_001 } },
      },
      speedFloorTps: null,
    },
    expect: { output: 'bad' },
  },
  {
    description: 'a served call with a gap of exactly 3s grades good',
    given: {
      attempt: {
        tag: 'a',
        outcome: 'served',
        observed: { ...OBSERVED_HEALTHY, widestGap: { milliseconds: 3_000 } },
      },
      speedFloorTps: null,
    },
    expect: { output: 'good' },
  },
  {
    description:
      'a served call under the speed floor with 50+ tokens grades bad',
    given: {
      attempt: {
        tag: 'a',
        outcome: 'served',
        observed: { ...OBSERVED_HEALTHY, speedTps: 30, outputTokensEst: 50 },
      },
      speedFloorTps: 50,
    },
    expect: { output: 'bad' },
  },
  {
    description:
      'a served call under the speed floor with under 50 tokens is not judged',
    given: {
      attempt: {
        tag: 'a',
        outcome: 'served',
        observed: { ...OBSERVED_HEALTHY, speedTps: 30, outputTokensEst: 49 },
      },
      speedFloorTps: 50,
    },
    expect: { output: 'good' },
  },
  {
    description: 'a slow served call with no speed floor grades good',
    given: {
      attempt: {
        tag: 'a',
        outcome: 'served',
        observed: { ...OBSERVED_HEALTHY, speedTps: 5 },
      },
      speedFloorTps: null,
    },
    expect: { output: 'good' },
  },
  {
    description: 'a served call over the speed floor grades good',
    given: {
      attempt: { tag: 'a', outcome: 'served', observed: OBSERVED_HEALTHY },
      speedFloorTps: 50,
    },
    expect: { output: 'good' },
  },
];

describe('asCallMarkGrade', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asCallMarkGrade(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});
