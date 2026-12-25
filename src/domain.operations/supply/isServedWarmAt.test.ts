import { asIsoTimeStamp } from 'iso-time';

import { isServedWarmAt } from './isServedWarmAt';

const SENT_AT = asIsoTimeStamp('2026-12-25T10:05:00.000Z');
const WINDOW = { minutes: 5 };

const TEST_CASES = [
  {
    description: 'a head never served is cold',
    given: { servedAt: null },
    expect: false,
  },
  {
    description: 'a head served a minute before the send is warm',
    given: { servedAt: '2026-12-25T10:04:00.000Z' },
    expect: true,
  },
  {
    description: 'a head served at the window edge is warm',
    given: { servedAt: '2026-12-25T10:00:00.000Z' },
    expect: true,
  },
  {
    description: 'a head served before the window is cold',
    given: { servedAt: '2026-12-25T09:59:59.999Z' },
    expect: false,
  },
  {
    description:
      'a head served in the same ms as the send is cold: it was in flight',
    given: { servedAt: '2026-12-25T10:05:00.000Z' },
    expect: false,
  },
  {
    description: 'a head served after the send is cold: a cold burst (case=8)',
    given: { servedAt: '2026-12-25T10:05:01.000Z' },
    expect: false,
  },
];

describe('isServedWarmAt', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(
        isServedWarmAt({
          servedAt:
            thisCase.given.servedAt === null
              ? null
              : asIsoTimeStamp(thisCase.given.servedAt),
          sentAt: SENT_AT,
          window: WINDOW,
        }),
      ).toEqual(thisCase.expect);
    }),
  );
});
