import { asCacheReadCounts } from './asCacheReadCounts';

describe('asCacheReadCounts', () => {
  const TEST_CASES = [
    {
      description: 'an absent entry is zero of each',
      given: undefined,
      expect: { misses: 0, reads: 0 },
    },
    {
      description: 'a valid entry reads as written',
      given: JSON.stringify({ misses: 2, reads: 1 }),
      expect: { misses: 2, reads: 1 },
    },
    {
      description: 'a negative count is a wrong shape: zero of each',
      given: JSON.stringify({ misses: -1, reads: 0 }),
      expect: { misses: 0, reads: 0 },
    },
    {
      description: 'a fraction is a wrong shape: zero of each',
      given: JSON.stringify({ misses: 1.5, reads: 0 }),
      expect: { misses: 0, reads: 0 },
    },
    {
      description: 'an entry of another shape is zero of each',
      given: JSON.stringify({ count: 2 }),
      expect: { misses: 0, reads: 0 },
    },
  ];

  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asCacheReadCounts({ cached: thisCase.given })).toEqual(
        thisCase.expect,
      );
    }),
  );
});
