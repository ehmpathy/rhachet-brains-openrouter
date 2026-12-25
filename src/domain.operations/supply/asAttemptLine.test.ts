import { asAttemptLine } from './asAttemptLine';

const OBSERVED = {
  total: { milliseconds: 4_300 },
  firstToken: { milliseconds: 900 },
  speedTps: 16.3,
  widestGap: { milliseconds: 2_250 },
  outputTokensEst: 40,
};

const TEST_CASES = [
  {
    description: 'a cancel names its observed figures',
    given: {
      attempt: { tag: 'phala', outcome: 'crawl' as const, observed: OBSERVED },
    },
    expect: {
      output:
        '  crawl     phala · observed first token 0.9s, 16.3 tok/s, widest gap 2.3s, 4.3s total',
    },
  },
  {
    description: 'any other fault names its outcome alone, even with figures',
    given: {
      attempt: { tag: 'relace', outcome: 'prose' as const, observed: OBSERVED },
    },
    expect: { output: '  prose     relace' },
  },
  {
    description: 'the column fits the longest outcome name',
    given: {
      attempt: { tag: 'wafer', outcome: 'throttled' as const, observed: null },
    },
    expect: { output: '  throttled wafer' },
  },
];

describe('asAttemptLine', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asAttemptLine(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});
