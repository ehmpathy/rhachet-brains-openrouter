import { isCacheReadCountsFlagged } from './isCacheReadCountsFlagged';

const TEST_CASES = [
  {
    description: 'no counts do not flag',
    given: { misses: 0, reads: 0 },
    expect: false,
  },
  {
    description: 'one miss does not flag: it may be one replica',
    given: { misses: 1, reads: 0 },
    expect: false,
  },
  {
    description: 'two misses and no read flag',
    given: { misses: 2, reads: 0 },
    expect: true,
  },
  {
    description: 'many misses and no read flag',
    given: { misses: 9, reads: 0 },
    expect: true,
  },
  {
    description: 'a read in the window vetoes the flag',
    given: { misses: 5, reads: 1 },
    expect: false,
  },
];

describe('isCacheReadCountsFlagged', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(isCacheReadCountsFlagged({ counts: thisCase.given })).toEqual(
        thisCase.expect,
      );
    }),
  );
});
