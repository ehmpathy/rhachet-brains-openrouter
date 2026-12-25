import { getOneStreamClockVerdict } from './getOneStreamClockVerdict';

type VerdictInput = Parameters<typeof getOneStreamClockVerdict>[0];

/**
 * .what = clocks with every clock on: latent at 10s, crawl floor 20 tok/s, mark 300 tokens
 * .why = each case reads one clock against one progress
 */
const CLOCKS_ALL: VerdictInput['clocks'] = {
  latentMs: 10_000,
  crawlFloorTps: 20,
  crawlProbeMs: 2_000,
  crawlMarkTokens: 300,
  stallMs: 15_000,
};

const TEST_CASES: {
  description: string;
  given: VerdictInput;
  expect: { output: ReturnType<typeof getOneStreamClockVerdict> };
}[] = [
  {
    description: 'no first token and no latent clock: naught to wait on',
    given: {
      clocks: { ...CLOCKS_ALL, latentMs: null },
      progress: { firstTokenMs: null, lastChunkMs: null, outputTokensEst: 0 },
      nowMs: 60_000,
    },
    expect: { output: { fire: null, waitMs: null } },
  },
  {
    description: 'no first token before the latent bound: wait out the rest',
    given: {
      clocks: CLOCKS_ALL,
      progress: { firstTokenMs: null, lastChunkMs: null, outputTokensEst: 0 },
      nowMs: 4_000,
    },
    expect: { output: { fire: null, waitMs: 6_000 } },
  },
  {
    description: 'no first token at the latent bound: latent fires',
    given: {
      clocks: CLOCKS_ALL,
      progress: { firstTokenMs: null, lastChunkMs: null, outputTokensEst: 0 },
      nowMs: 10_000,
    },
    expect: { output: { fire: 'latent', waitMs: null } },
  },
  {
    description: '15s of silence after the last chunk: stalled fires',
    given: {
      clocks: CLOCKS_ALL,
      progress: {
        firstTokenMs: 1_000,
        lastChunkMs: 5_000,
        outputTokensEst: 400,
      },
      nowMs: 20_000,
    },
    expect: { output: { fire: 'stalled', waitMs: null } },
  },
  {
    description:
      'with no chunk past the first token, the stall reads from the first token',
    given: {
      clocks: { ...CLOCKS_ALL, crawlFloorTps: null },
      progress: { firstTokenMs: 1_000, lastChunkMs: null, outputTokensEst: 0 },
      nowMs: 16_000,
    },
    expect: { output: { fire: 'stalled', waitMs: null } },
  },
  {
    description:
      'a slow stream past the probe window, under the mark: crawl fires',
    given: {
      clocks: CLOCKS_ALL,
      progress: {
        firstTokenMs: 1_000,
        lastChunkMs: 4_500,
        outputTokensEst: 30,
      },
      nowMs: 5_000,
    },
    expect: { output: { fire: 'crawl', waitMs: null } },
  },
  {
    description:
      'a slow stream inside the probe window: not judged, wait to the probe end',
    given: {
      clocks: CLOCKS_ALL,
      progress: { firstTokenMs: 1_000, lastChunkMs: 1_500, outputTokensEst: 1 },
      nowMs: 2_000,
    },
    expect: { output: { fire: null, waitMs: 1_000 } },
  },
  {
    description:
      'a slow stream past the 15% mark: crawl is closed, wait to the stall',
    given: {
      clocks: CLOCKS_ALL,
      progress: {
        firstTokenMs: 1_000,
        lastChunkMs: 50_000,
        outputTokensEst: 300,
      },
      nowMs: 60_000,
    },
    expect: { output: { fire: null, waitMs: 5_000 } },
  },
  {
    description: 'a healthy stream past the probe window: wait to the stall',
    given: {
      clocks: CLOCKS_ALL,
      progress: {
        firstTokenMs: 1_000,
        lastChunkMs: 4_900,
        outputTokensEst: 200,
      },
      nowMs: 5_000,
    },
    expect: { output: { fire: null, waitMs: 14_900 } },
  },
  {
    description: 'no crawl clock: a slow stream is not judged',
    given: {
      clocks: { ...CLOCKS_ALL, crawlFloorTps: null },
      progress: { firstTokenMs: 1_000, lastChunkMs: 4_500, outputTokensEst: 1 },
      nowMs: 5_000,
    },
    expect: { output: { fire: null, waitMs: 14_500 } },
  },
];

describe('getOneStreamClockVerdict', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(getOneStreamClockVerdict(thisCase.given)).toEqual(
        thisCase.expect.output,
      );
    }),
  );
});
