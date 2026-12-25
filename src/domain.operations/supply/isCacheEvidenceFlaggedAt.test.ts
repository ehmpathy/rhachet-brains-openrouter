import { asIsoTimeStamp } from 'iso-time';

import { CACHE_EVIDENCE_NONE } from './asCacheEvidence';
import { isCacheEvidenceFlaggedAt } from './isCacheEvidenceFlaggedAt';

const AT = asIsoTimeStamp('2026-12-25T10:00:00.000Z');

const TEST_CASES = [
  { description: 'no flag is unflagged', given: null, expect: false },
  {
    description: 'a flag that ends later is flagged',
    given: '2026-12-26T10:00:00.000Z',
    expect: true,
  },
  {
    description: 'a flag that ends at this moment is unflagged',
    given: '2026-12-25T10:00:00.000Z',
    expect: false,
  },
  {
    description: 'a flag that ended is unflagged, with no write',
    given: '2026-12-24T10:00:00.000Z',
    expect: false,
  },
];

describe('isCacheEvidenceFlaggedAt', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(
        isCacheEvidenceFlaggedAt({
          evidence: {
            ...CACHE_EVIDENCE_NONE,
            flaggedUntil:
              thisCase.given === null ? null : asIsoTimeStamp(thisCase.given),
          },
          at: AT,
        }),
      ).toEqual(thisCase.expect);
    }),
  );
});
