import { asStreamProgressNext } from './asStreamProgressNext';

describe('asStreamProgressNext', () => {
  const TEST_CASES: {
    description: string;
    given: Parameters<typeof asStreamProgressNext>[0];
    expect: { output: ReturnType<typeof asStreamProgressNext> };
  }[] = [
    {
      description: 'the first chunk sets the first token and no gap',
      given: {
        progress: { firstTokenMs: null, lastChunkMs: null, outputTokensEst: 0 },
        outputChars: 0,
        widestGapMs: 0,
        chunkAtMs: 800,
        chars: 8,
      },
      expect: {
        output: {
          progress: { firstTokenMs: 800, lastChunkMs: 800, outputTokensEst: 2 },
          outputChars: 8,
          widestGapMs: 0,
        },
      },
    },
    {
      description: 'a later chunk keeps the first token and widens the gap',
      given: {
        progress: { firstTokenMs: 800, lastChunkMs: 1_000, outputTokensEst: 2 },
        outputChars: 8,
        widestGapMs: 200,
        chunkAtMs: 4_000,
        chars: 4,
      },
      expect: {
        output: {
          progress: {
            firstTokenMs: 800,
            lastChunkMs: 4_000,
            outputTokensEst: 3,
          },
          outputChars: 12,
          widestGapMs: 3_000,
        },
      },
    },
    {
      description: 'a narrower gap keeps the widest one seen',
      given: {
        progress: { firstTokenMs: 800, lastChunkMs: 4_000, outputTokensEst: 3 },
        outputChars: 12,
        widestGapMs: 3_000,
        chunkAtMs: 4_100,
        chars: 4,
      },
      expect: {
        output: {
          progress: {
            firstTokenMs: 800,
            lastChunkMs: 4_100,
            outputTokensEst: 4,
          },
          outputChars: 16,
          widestGapMs: 3_000,
        },
      },
    },
  ];
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asStreamProgressNext(thisCase.given)).toEqual(
        thisCase.expect.output,
      );
    }),
  );
});
