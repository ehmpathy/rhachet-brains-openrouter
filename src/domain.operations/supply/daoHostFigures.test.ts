import { asIsoTimeStamp } from 'iso-time';
import { given, then, useThen, when } from 'test-fns';

import { daoHostFigures } from './daoHostFigures';

const MODEL_FLASH = 'deepseek/deepseek-v4.1-flash';
const MODEL_PRO = 'deepseek/deepseek-v4-pro-0813';

/**
 * .what = the moment each read is judged against
 * .why = the reads sit at 12:00 – 12:05; as of 12:10 each is inside the 30-min window
 */
const AS_OF = asIsoTimeStamp('2026-12-25T12:10:00.000Z');

describe('daoHostFigures', () => {
  beforeEach(() => daoHostFigures.del());
  afterAll(() => daoHostFigures.del());

  given('[case1] an empty memory', () => {
    when('[t0] the reads of a host are fetched', () => {
      const reads = useThen('it reads', async () =>
        daoHostFigures.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: AS_OF,
        }),
      );
      then('the host holds no read', () => {
        expect(reads).toEqual({ wafer: [] });
      });
    });
  });

  given('[case2] two endpoint reads of two hosts', () => {
    when('[t0] the reads are fetched back', () => {
      const reads = useThen('it reads', async () => {
        daoHostFigures.setAll({
          model: MODEL_FLASH,
          at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
          reads: [
            { tag: 'wafer', throughputTps: 80 },
            { tag: 'phala', throughputTps: 50 },
          ],
        });
        daoHostFigures.setAll({
          model: MODEL_FLASH,
          at: asIsoTimeStamp('2026-12-25T12:05:00.000Z'),
          reads: [{ tag: 'wafer', throughputTps: 70 }],
        });
        return daoHostFigures.getAll({
          model: MODEL_FLASH,
          tags: ['wafer', 'phala'],
          asOf: AS_OF,
        });
      });
      then('each host holds its own series, in order', () => {
        expect(reads).toEqual({
          wafer: [
            {
              at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
              throughputTps: 80,
            },
            {
              at: asIsoTimeStamp('2026-12-25T12:05:00.000Z'),
              throughputTps: 70,
            },
          ],
          phala: [
            {
              at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
              throughputTps: 50,
            },
          ],
        });
      });
    });
  });

  given('[case3] a read with a null throughput', () => {
    when('[t0] the reads are fetched back', () => {
      const reads = useThen('it reads', async () => {
        daoHostFigures.setAll({
          model: MODEL_FLASH,
          at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
          reads: [{ tag: 'wafer', throughputTps: null }],
        });
        return daoHostFigures.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: AS_OF,
        });
      });
      then('the null read is skipped', () => {
        expect(reads).toEqual({ wafer: [] });
      });
    });
  });

  given('[case4] a read older than 30 min when a new one lands', () => {
    when('[t0] the reads are fetched back', () => {
      const reads = useThen('it reads', async () => {
        daoHostFigures.setAll({
          model: MODEL_FLASH,
          at: asIsoTimeStamp('2026-12-25T11:29:00.000Z'),
          reads: [{ tag: 'wafer', throughputTps: 100 }],
        });
        daoHostFigures.setAll({
          model: MODEL_FLASH,
          at: asIsoTimeStamp('2026-12-25T11:45:00.000Z'),
          reads: [{ tag: 'wafer', throughputTps: 90 }],
        });
        daoHostFigures.setAll({
          model: MODEL_FLASH,
          at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
          reads: [{ tag: 'wafer', throughputTps: 80 }],
        });
        return daoHostFigures.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: AS_OF,
        });
      });
      then('the old read is dropped and the newer ones kept', () => {
        expect(reads.wafer?.map((read) => read.throughputTps)).toEqual([
          90, 80,
        ]);
      });
    });
  });

  given('[case5] reads for one tag on two models', () => {
    when('[t0] one model is fetched', () => {
      const reads = useThen('it reads', async () => {
        daoHostFigures.setAll({
          model: MODEL_FLASH,
          at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
          reads: [{ tag: 'wafer', throughputTps: 80 }],
        });
        daoHostFigures.setAll({
          model: MODEL_PRO,
          at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
          reads: [{ tag: 'wafer', throughputTps: 40 }],
        });
        return daoHostFigures.getAll({
          model: MODEL_PRO,
          tags: ['wafer'],
          asOf: AS_OF,
        });
      });
      then('only that model’s reads are returned', () => {
        expect(reads).toEqual({
          wafer: [
            {
              at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
              throughputTps: 40,
            },
          ],
        });
      });
    });
  });
  given('[case6] a memory with one read, fetched by a caller', () => {
    when('[t0] the caller mutates the array it was handed', () => {
      const reads = useThen('it reads', async () => {
        daoHostFigures.setAll({
          model: MODEL_FLASH,
          at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
          reads: [{ tag: 'wafer', throughputTps: 80 }],
        });
        const handed = daoHostFigures.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: AS_OF,
        });
        handed.wafer?.push({
          at: asIsoTimeStamp('2026-12-25T12:01:00.000Z'),
          throughputTps: 1,
        }); // .note = deliberate mutation: the hazard under test
        return daoHostFigures.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: AS_OF,
        });
      });
      then('the store is unchanged', () => {
        expect(reads).toEqual({
          wafer: [
            {
              at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
              throughputTps: 80,
            },
          ],
        });
      });
    });
  });

  // .why = a clamp: a read past the window once reached the slide after a gap between asks
  given('[case7] a read older than 30 min as of the read moment', () => {
    beforeEach(() => daoHostFigures.del());
    when('[t0] the reads are read 31 min after the last write', () => {
      const scene = useThen('it reads', async () => {
        daoHostFigures.setAll({
          model: MODEL_FLASH,
          at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
          reads: [{ tag: 'wafer', throughputTps: 120 }],
        });
        return daoHostFigures.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: asIsoTimeStamp('2026-12-25T12:31:00.000Z'),
        });
      });
      then(
        'the expired read is left out, so it cannot set a slide high',
        () => {
          expect(scene).toEqual({ wafer: [] });
        },
      );
    });
  });
});
