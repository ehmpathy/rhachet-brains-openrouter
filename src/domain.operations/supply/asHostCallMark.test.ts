import { asIsoTimeStamp } from 'iso-time';

import type { ObservedCall } from '../../domain.objects/ObservedCall';
import { asHostCallMark } from './asHostCallMark';

const AT = asIsoTimeStamp('2026-10-05T15:06:00.000Z');

const OBSERVED_HEALTHY: ObservedCall = {
  total: { milliseconds: 5_000 },
  firstToken: { milliseconds: 500 },
  speedTps: 80,
  widestGap: { milliseconds: 400 },
  outputTokensEst: 300,
};

describe('asHostCallMark', () => {
  const TEST_CASES: {
    description: string;
    given: Parameters<typeof asHostCallMark>[0];
    expect: { output: ReturnType<typeof asHostCallMark> };
  }[] = [
    {
      description: 'a healthy served call marks good, with its speed',
      given: {
        attempt: { tag: 'a', outcome: 'served', observed: OBSERVED_HEALTHY },
        model: 'm',
        at: AT,
        speedFloorTps: 50,
      },
      expect: {
        output: { model: 'm', tag: 'a', at: AT, bad: false, speedTps: 80 },
      },
    },
    {
      description: 'a serve with naught observed marks good, with no speed',
      given: {
        attempt: { tag: 'a', outcome: 'served', observed: null },
        model: 'm',
        at: AT,
        speedFloorTps: 50,
      },
      expect: {
        output: { model: 'm', tag: 'a', at: AT, bad: false, speedTps: null },
      },
    },
    {
      description:
        'a served call under the speed floor marks bad, with its speed',
      given: {
        attempt: {
          tag: 'a',
          outcome: 'served',
          observed: { ...OBSERVED_HEALTHY, speedTps: 20 },
        },
        model: 'm',
        at: AT,
        speedFloorTps: 50,
      },
      expect: {
        output: { model: 'm', tag: 'a', at: AT, bad: true, speedTps: 20 },
      },
    },
    {
      description: 'a cancel marks bad, with no speed',
      given: {
        attempt: { tag: 'a', outcome: 'crawl', observed: OBSERVED_HEALTHY },
        model: 'm',
        at: AT,
        speedFloorTps: 50,
      },
      expect: {
        output: { model: 'm', tag: 'a', at: AT, bad: true, speedTps: null },
      },
    },
    {
      description: 'a throttle marks bad',
      given: {
        attempt: { tag: 'a', outcome: 'throttled', observed: null },
        model: 'm',
        at: AT,
        speedFloorTps: null,
      },
      expect: {
        output: { model: 'm', tag: 'a', at: AT, bad: true, speedTps: null },
      },
    },
    {
      description: 'a refusal leaves no mark',
      given: {
        attempt: { tag: 'a', outcome: 'refused', observed: null },
        model: 'm',
        at: AT,
        speedFloorTps: null,
      },
      expect: { output: null },
    },
  ];
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asHostCallMark(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});
