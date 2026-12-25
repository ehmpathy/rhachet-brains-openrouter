import { asCacheReadCountsAdded } from './asCacheReadCountsAdded';

const TEST_CASES = [
  {
    description: 'a miss on an absent entry is the first miss',
    given: { prior: undefined, outcome: 'miss' as const },
    expect: { misses: 1, reads: 0 },
  },
  {
    description: 'a read on an absent entry is the first read',
    given: { prior: undefined, outcome: 'read' as const },
    expect: { misses: 0, reads: 1 },
  },
  {
    description: 'a miss adds to the prior counts',
    given: {
      prior: JSON.stringify({ misses: 1, reads: 2 }),
      outcome: 'miss' as const,
    },
    expect: { misses: 2, reads: 2 },
  },
  {
    description: 'a wrong-shape prior reads as empty',
    given: { prior: JSON.stringify({ n: 'x' }), outcome: 'miss' as const },
    expect: { misses: 1, reads: 0 },
  },
];

describe('asCacheReadCountsAdded', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(JSON.parse(asCacheReadCountsAdded(thisCase.given))).toEqual(
        thisCase.expect,
      );
    }),
  );
});
