import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { asRankedReport } from './asRankedReport';

const genVerdict = (input: {
  tag: string;
  failed: string | null;
  skipped?: string;
  tps?: number;
}) => ({
  endpoint: {
    providerName: input.tag,
    tag: input.tag,
    quantization: null,
    supportedParameters: [],
    pricePromptUsdPerToken: 0.00000003,
    priceCompletionUsdPerToken: 0.0000005,
    throughputTps: input.tps ?? 80,
    maxCompletionTokens: null,
    latency: {
      p50: { milliseconds: 800 },
      p75: { milliseconds: 1200 },
      p90: { milliseconds: 2000 },
      p99: { milliseconds: 5000 },
    },
    uptimePct: { last5m: 99.5, last30m: 99.8 },
    zdr: true,
  } satisfies OpenRouterEndpoint,
  estUsd: 0.0000123456,
  failed: input.failed,
  skipped: input.skipped ?? null,
});

const VERDICTS = [
  // .note = the loser's tps matches the promise it failed, so a row reads true
  genVerdict({ tag: 'a', failed: 'speed 12tps < min 50tps', tps: 12 }),
  genVerdict({ tag: 'b', failed: null }),
  genVerdict({ tag: 'c', failed: null }),
  genVerdict({ tag: 'd', failed: null }),
  genVerdict({ tag: 'e', failed: null }),
  genVerdict({
    tag: 'f',
    failed: null,
    skipped: 'skip: record (observed 2 bad calls in 15 min)',
  }),
];

describe('asRankedReport', () => {
  const TEST_CASES = [
    {
      description: 'it keeps every row through the winner, and three past it',
      given: { servedTag: 'b' },
      expect: { tags: ['a', 'b', 'c', 'd', 'e'] },
    },
    {
      description: 'a winner near the tail keeps all rows to the end',
      given: { servedTag: 'e' },
      expect: { tags: ['a', 'b', 'c', 'd', 'e', 'f'] },
    },
    {
      description: 'a winner absent from the verdicts keeps the head',
      given: { servedTag: 'zz' },
      expect: { tags: ['a', 'b', 'c', 'd'] },
    },
  ];

  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      const ranked = asRankedReport({
        verdicts: VERDICTS,
        servedTag: thisCase.given.servedTag,
        skipsLifted: false,
      });
      expect(ranked.map((row) => row.tag)).toEqual(thisCase.expect.tags);
    }),
  );

  test('the ranked rows a caller audits match snapshot', () => {
    // .why = the live supply snapshot masks these rows; here they are exact
    expect(
      asRankedReport({
        verdicts: VERDICTS,
        servedTag: 'b',
        skipsLifted: false,
      }),
    ).toMatchSnapshot();
  });

  test('the ranked rows with a record skip and a slide skip match snapshot', () => {
    // .why = a `skip:` verdict is a caller-faced row; both skip kinds are pinned exact
    const ranked = asRankedReport({
      verdicts: [
        genVerdict({
          tag: 'wafer',
          failed: null,
          skipped: 'skip: record (observed 2 bad calls in 15 min)',
        }),
        genVerdict({
          tag: 'phala',
          failed: null,
          skipped: 'skip: slide (reported p50 100 → 85, −15%)',
          tps: 85,
        }),
        genVerdict({ tag: 'relace', failed: null }),
        genVerdict({ tag: 'fireworks', failed: null }),
      ],
      servedTag: 'relace',
      skipsLifted: false,
    });
    expect(ranked.map((row) => row.verdict)).toEqual([
      'skip: record (observed 2 bad calls in 15 min)',
      'skip: slide (reported p50 100 → 85, −15%)',
      'qualified',
      'qualified',
    ]);
    expect(ranked).toMatchSnapshot();
  });

  test('the ranked rows with every skip lifted read qualified, and match snapshot', () => {
    // .why = when every host would sit out, each skip is lifted and the host returns;
    //        its verdict must not read as a skip
    const ranked = asRankedReport({
      verdicts: [
        genVerdict({
          tag: 'wafer',
          failed: null,
          skipped: 'skip: record (observed 2 bad calls in 15 min)',
        }),
        genVerdict({
          tag: 'phala',
          failed: null,
          skipped: 'skip: slide (reported p50 100 → 85, −15%)',
          tps: 85,
        }),
        genVerdict({
          tag: 'relace',
          failed: 'speed 12tps < min 50tps',
          tps: 12,
        }),
      ],
      servedTag: 'wafer',
      skipsLifted: true,
    });
    expect(ranked.map((row) => row.verdict)).toEqual([
      'qualified (skip lifted: record (observed 2 bad calls in 15 min))',
      'qualified (skip lifted: slide (reported p50 100 → 85, −15%))',
      'speed 12tps < min 50tps',
    ]);
    expect(ranked).toMatchSnapshot();
  });

  test('each row names its failed promise, or reads qualified', () => {
    const [loser, winner] = asRankedReport({
      verdicts: VERDICTS,
      servedTag: 'b',
      skipsLifted: false,
    });
    expect(loser?.verdict).toEqual('speed 12tps < min 50tps');
    expect(winner?.verdict).toEqual('qualified');
  });

  test('a host that sits the ask out names its skip', () => {
    const ranked = asRankedReport({
      verdicts: VERDICTS,
      servedTag: 'e',
      skipsLifted: false,
    });
    expect(ranked.find((row) => row.tag === 'f')?.verdict).toEqual(
      'skip: record (observed 2 bad calls in 15 min)',
    );
  });

  test('the estimate is rounded to three significant figures', () => {
    const [row] = asRankedReport({
      verdicts: VERDICTS,
      servedTag: 'b',
      skipsLifted: false,
    });
    expect(row?.estUsd).toEqual(0.0000123);
  });
});
