import { asIsoTimeStamp } from 'iso-time';

import type { HostFigureRead } from './daoHostFigures';
import { getOneHostSlide } from './getOneHostSlide';

/**
 * .what = reads of a host whose high over 30 min was 100 tok/s
 * .why = each case reads a now figure against this high
 */
const READS_HIGH_100: HostFigureRead[] = [
  { at: asIsoTimeStamp('2026-12-25T11:35:00.000Z'), throughputTps: 95 },
  { at: asIsoTimeStamp('2026-12-25T11:45:00.000Z'), throughputTps: 100 },
  { at: asIsoTimeStamp('2026-12-25T11:55:00.000Z'), throughputTps: 98 },
];

const TEST_CASES: {
  description: string;
  given: Parameters<typeof getOneHostSlide>[0];
  expect: { output: ReturnType<typeof getOneHostSlide> };
}[] = [
  {
    description: 'no prior reads: no slide',
    given: { reads: [], throughputTpsNow: 50 },
    expect: { output: null },
  },
  {
    description: 'no figure now: no slide',
    given: { reads: READS_HIGH_100, throughputTpsNow: null },
    expect: { output: null },
  },
  {
    description: 'now 9% under the high: no slide',
    given: { reads: READS_HIGH_100, throughputTpsNow: 91 },
    expect: { output: null },
  },
  {
    description: 'now 10% under the high: a slide',
    given: { reads: READS_HIGH_100, throughputTpsNow: 90 },
    expect: { output: { highTps: 100, nowTps: 90, dropFraction: 0.1 } },
  },
  {
    description: 'now 20% under the high: a slide',
    given: { reads: READS_HIGH_100, throughputTpsNow: 80 },
    expect: { output: { highTps: 100, nowTps: 80, dropFraction: 0.2 } },
  },
  {
    description: 'now above every read: no slide',
    given: { reads: READS_HIGH_100, throughputTpsNow: 120 },
    expect: { output: null },
  },
  {
    description: 'every figure zero: no slide',
    given: {
      reads: [
        { at: asIsoTimeStamp('2026-12-25T11:55:00.000Z'), throughputTps: 0 },
      ],
      throughputTpsNow: 0,
    },
    expect: { output: null },
  },
];

describe('getOneHostSlide', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(getOneHostSlide(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});
