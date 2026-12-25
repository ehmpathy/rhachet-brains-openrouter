import { asSupplyCacheHit } from './asSupplyCacheHit';

describe('asSupplyCacheHit', () => {
  const TEST_CASES = [
    {
      description: 'a near-full read rounds to 2 places',
      given: { prompt: 13600, cached: 13568 },
      expect: 1,
    },
    { description: 'half', given: { prompt: 2000, cached: 1000 }, expect: 0.5 },
    { description: 'a miss', given: { prompt: 2000, cached: 0 }, expect: 0 },
    {
      description: 'no prompt tokens reads 0, never NaN',
      given: { prompt: 0, cached: 0 },
      expect: 0,
    },
  ];

  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asSupplyCacheHit({ tokens: thisCase.given })).toEqual(
        thisCase.expect,
      );
    }),
  );
});
