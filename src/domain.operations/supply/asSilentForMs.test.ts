import { asSilentForMs } from './asSilentForMs';

const PROGRESS = {
  firstTokenMs: 1_000,
  lastChunkMs: 4_000,
  outputTokensEst: 50,
};

describe('asSilentForMs', () => {
  const TEST_CASES: {
    description: string;
    given: Parameters<typeof asSilentForMs>[0];
    expect: { output: number | null };
  }[] = [
    {
      description:
        'a stall before the bound names the time since the last chunk',
      given: {
        verdict: { fire: 'stalled' },
        isBoundHit: false,
        nowMs: 19_000,
        progress: PROGRESS,
      },
      expect: { output: 15_000 },
    },
    {
      description: 'a stall at the bound names no silence',
      given: {
        verdict: { fire: 'stalled' },
        isBoundHit: true,
        nowMs: 19_000,
        progress: PROGRESS,
      },
      expect: { output: null },
    },
    {
      description: 'a crawl names no silence',
      given: {
        verdict: { fire: 'crawl' },
        isBoundHit: false,
        nowMs: 19_000,
        progress: PROGRESS,
      },
      expect: { output: null },
    },
    {
      description: 'no clock fired: no silence',
      given: {
        verdict: { fire: null },
        isBoundHit: true,
        nowMs: 19_000,
        progress: PROGRESS,
      },
      expect: { output: null },
    },
    {
      description: 'a stall with no chunk yet reads zero',
      given: {
        verdict: { fire: 'stalled' },
        isBoundHit: false,
        nowMs: 19_000,
        progress: { firstTokenMs: null, lastChunkMs: null, outputTokensEst: 0 },
      },
      expect: { output: 0 },
    },
  ];
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asSilentForMs(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});
