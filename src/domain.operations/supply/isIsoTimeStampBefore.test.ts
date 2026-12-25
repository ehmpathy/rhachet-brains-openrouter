import { asIsoTimeStamp } from 'iso-time';

import { isIsoTimeStampBefore } from './isIsoTimeStampBefore';

const TEST_CASES = [
  {
    description: 'an earlier stamp is before a later one',
    given: {
      stamp: '2026-12-25T10:00:00.000Z',
      than: '2026-12-25T10:00:00.001Z',
    },
    expect: true,
  },
  {
    description: 'a later stamp is not before an earlier one',
    given: {
      stamp: '2026-12-25T10:00:00.001Z',
      than: '2026-12-25T10:00:00.000Z',
    },
    expect: false,
  },
  {
    description: 'a stamp is not before itself',
    given: {
      stamp: '2026-12-25T10:00:00.000Z',
      than: '2026-12-25T10:00:00.000Z',
    },
    expect: false,
  },
  {
    description:
      'a stamp with no milliseconds compares by time, never by text width',
    given: { stamp: '2026-12-25T10:00:00Z', than: '2026-12-25T10:00:00.500Z' },
    expect: true,
  },
];

describe('isIsoTimeStampBefore', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(
        isIsoTimeStampBefore({
          stamp: asIsoTimeStamp(thisCase.given.stamp),
          than: asIsoTimeStamp(thisCase.given.than),
        }),
      ).toEqual(thisCase.expect);
    }),
  );
});
