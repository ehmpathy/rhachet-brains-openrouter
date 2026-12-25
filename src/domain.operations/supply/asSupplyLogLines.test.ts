import { given, then, useThen, when } from 'test-fns';

import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import type { SupplyTime } from '../../domain.objects/SupplyTime';
import { asSupplyLogLines } from './asSupplyLogLines';

const ATTEMPT_SERVED: FloorAttempt = {
  tag: 'together',
  outcome: 'served',
  observed: {
    totalMs: 4_200,
    firstTokenMs: 400,
    speedTps: 210,
    widestGapMs: 300,
    outputTokensEst: 600,
  },
};

const TIME_WITHIN: SupplyTime = {
  reported: {
    latencyMs: { p50: 300, p99: 2_000 },
    throughputTps: 200,
    uptimePct: { last5m: 100, last30m: 100 },
  },
  estimated: { expectedMs: 3_300 },
  observed: {
    totalMs: 4_200,
    firstTokenMs: 400,
    speedTps: 210,
    widestGapMs: 300,
    walkMs: 0,
    tokens: { input: 1_000, output: 600, reason: null },
  },
  cause: 'within',
};

describe('asSupplyLogLines', () => {
  given('[case1] a clean within ask: no cancel, no skip', () => {
    when('[t0] the lines are built', () => {
      const result = useThen('it builds', async () => ({
        lines: asSupplyLogLines({
          attempts: [ATTEMPT_SERVED],
          skipped: [],
          skipsLifted: false,
          time: TIME_WITHIN,
        }),
      }));
      then('no line is written', () => {
        expect(result.lines).toEqual([]);
      });
    });
  });

  given(
    '[case2] a walk with each cancel kind, a throttle, and a slow served ask',
    () => {
      when('[t0] the lines are built', () => {
        const result = useThen('it builds', async () => ({
          lines: asSupplyLogLines({
            attempts: [
              { tag: 'phala', outcome: 'throttled', observed: null },
              { tag: 'wafer', outcome: 'latent', observed: null },
              {
                tag: 'relace',
                outcome: 'crawl',
                observed: {
                  totalMs: 3_000,
                  firstTokenMs: 900,
                  speedTps: 11,
                  widestGapMs: 1_200,
                  outputTokensEst: 20,
                },
              },
              {
                tag: 'morph',
                outcome: 'stalled',
                observed: {
                  totalMs: 16_500,
                  firstTokenMs: 1_500,
                  speedTps: null,
                  widestGapMs: 15_000,
                  outputTokensEst: 5,
                },
              },
              ATTEMPT_SERVED,
            ],
            skipped: [],
            skipsLifted: false,
            time: {
              ...TIME_WITHIN,
              observed: {
                ...TIME_WITHIN.observed,
                totalMs: 25_200,
                walkMs: 21_000,
              },
              cause: 'walk',
            },
          }),
        }));
        then('one line per cancel, plus one slow line', () => {
          expect(result.lines).toHaveLength(4);
        });
        then('the throttle writes no line', () => {
          expect(result.lines.join('\n')).not.toContain('phala');
        });
        then('each cancel line names its host and fault', () => {
          expect(result.lines.slice(0, 3)).toEqual([
            expect.stringContaining('hop cancelled: wafer · latent'),
            expect.stringContaining('hop cancelled: relace · crawl'),
            expect.stringContaining('hop cancelled: morph · stalled'),
          ]);
        });
        then('a cancel line shows its observed figures', () => {
          expect(result.lines[1]).toContain(
            'observed first token 0.9s, 11 tok/s, widest gap 1.2s',
          );
        });
        then('a cancel with no observed figures shows dashes', () => {
          expect(result.lines[0]).toContain(
            'observed first token —, — tok/s, widest gap —',
          );
        });
        then('the slow line names observed vs expected and the cause', () => {
          expect(result.lines[3]).toContain(
            'slow ask: observed 25.2s vs expected 3.3s (estimated)',
          );
          expect(result.lines[3]).toContain('cause: walk');
        });
        then('the lines match the snapshot', () => {
          expect(result.lines).toMatchSnapshot();
        });
      });
    },
  );

  given('[case3] skipped hosts', () => {
    when('[t0] the skips held', () => {
      const result = useThen('it builds', async () => ({
        lines: asSupplyLogLines({
          attempts: [ATTEMPT_SERVED],
          skipped: [
            { tag: 'wafer', why: '2 bad calls in 15 min (observed)' },
            {
              tag: 'phala',
              why: 'p50 slid 20% under its 30-min high (reported)',
            },
          ],
          skipsLifted: false,
          time: TIME_WITHIN,
        }),
      }));
      then('one skip line per host', () => {
        expect(result.lines).toEqual([
          'host skipped: wafer · 2 bad calls in 15 min (observed)',
          'host skipped: phala · p50 slid 20% under its 30-min high (reported)',
        ]);
      });
      then('the lines match the snapshot', () => {
        expect(result.lines).toMatchSnapshot();
      });
    });

    when('[t1] the skips were lifted since every host would sit out', () => {
      const result = useThen('it builds', async () => ({
        lines: asSupplyLogLines({
          attempts: [ATTEMPT_SERVED],
          skipped: [{ tag: 'wafer', why: '2 bad calls in 15 min (observed)' }],
          skipsLifted: true,
          time: TIME_WITHIN,
        }),
      }));
      then('the line says the host was kept, skip lifted', () => {
        expect(result.lines).toEqual([
          'host kept, skip lifted (every host would sit out): wafer · 2 bad calls in 15 min (observed)',
        ]);
      });
    });
  });

  given(
    '[case4] a served ask whose cause is crawl, with no expected time',
    () => {
      when('[t0] the lines are built', () => {
        const result = useThen('it builds', async () => ({
          lines: asSupplyLogLines({
            attempts: [ATTEMPT_SERVED],
            skipped: [],
            skipsLifted: false,
            time: {
              ...TIME_WITHIN,
              estimated: { expectedMs: null },
              observed: { ...TIME_WITHIN.observed, speedTps: 18 },
              cause: 'crawl',
            },
          }),
        }));
        then('one slow line, with a dash for the expected time', () => {
          expect(result.lines).toEqual([
            'slow ask: observed 4.2s vs expected — (estimated) · first token 0.4s · 18 tok/s · widest gap 0.3s · cause: crawl',
          ]);
        });
      });
    },
  );

  given('[case5] no time record', () => {
    when('[t0] the lines are built', () => {
      const result = useThen('it builds', async () => ({
        lines: asSupplyLogLines({
          attempts: [],
          skipped: [],
          skipsLifted: false,
          time: null,
        }),
      }));
      then('no line is written', () => {
        expect(result.lines).toEqual([]);
      });
    });
  });
});
