import type { ObservedCall } from '../../domain.objects/ObservedCall';
import { asObservedPhrase } from './asObservedPhrase';

const TEST_CASES: {
  description: string;
  given: { observed: ObservedCall | null };
  expect: { output: string };
}[] = [
  {
    description: 'a hop with no stream reads as dashes',
    given: { observed: null },
    expect: {
      output: 'observed first token —, — tok/s, widest gap —, — total',
    },
  },
  {
    description: 'a stream that sent no token names first token none',
    given: {
      observed: {
        total: { milliseconds: 5_120 },
        firstToken: null,
        speedTps: null,
        widestGap: { milliseconds: 0 },
        outputTokensEst: 0,
      },
    },
    expect: {
      output: 'observed first token none, — tok/s, widest gap 0.0s, 5.1s total',
    },
  },
  {
    description: 'a stream that crawled names each figure in seconds',
    given: {
      observed: {
        total: { milliseconds: 4_300 },
        firstToken: { milliseconds: 900 },
        speedTps: 16.3,
        widestGap: { milliseconds: 2_250 },
        outputTokensEst: 40,
      },
    },
    expect: {
      output:
        'observed first token 0.9s, 16.3 tok/s, widest gap 2.3s, 4.3s total',
    },
  },
];

describe('asObservedPhrase', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asObservedPhrase(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});
