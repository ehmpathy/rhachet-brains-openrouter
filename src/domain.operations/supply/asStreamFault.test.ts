import { asStreamFault } from './asStreamFault';

const TEST_CASES = [
  {
    description: 'the bound names a stall, whatever clock fired',
    given: {
      verdict: { fire: 'crawl' as const, waitMs: null },
      isBoundHit: true,
    },
    expect: { output: 'stalled' },
  },
  {
    description: 'a latent clock names itself',
    given: {
      verdict: { fire: 'latent' as const, waitMs: null },
      isBoundHit: false,
    },
    expect: { output: 'latent' },
  },
  {
    description: 'a crawl clock names itself',
    given: {
      verdict: { fire: 'crawl' as const, waitMs: null },
      isBoundHit: false,
    },
    expect: { output: 'crawl' },
  },
  {
    description: 'the stall clock names a stall',
    given: {
      verdict: { fire: 'stalled' as const, waitMs: null },
      isBoundHit: false,
    },
    expect: { output: 'stalled' },
  },
];

describe('asStreamFault', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asStreamFault(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});
