import { isCacheMissCountable } from './isCacheMissCountable';

const TEST_CASES = [
  {
    description: 'a warm long ask that read none counts',
    given: { warm: true, tokens: { prompt: 13600, cached: 0 } },
    expect: true,
  },
  {
    description: 'a cold ask never counts',
    given: { warm: false, tokens: { prompt: 13600, cached: 0 } },
    expect: false,
  },
  {
    description: 'an ask that read any of its head never counts',
    given: { warm: true, tokens: { prompt: 13600, cached: 64 } },
    expect: false,
  },
  {
    description: 'an ask of exactly 1,024 prompt tokens counts',
    given: { warm: true, tokens: { prompt: 1024, cached: 0 } },
    expect: true,
  },
  {
    description:
      'an ask of 1,023 prompt tokens is too short to cache, so never counts (F16)',
    given: { warm: true, tokens: { prompt: 1023, cached: 0 } },
    expect: false,
  },
];

describe('isCacheMissCountable', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(isCacheMissCountable(thisCase.given)).toEqual(thisCase.expect);
    }),
  );
});
