import { asIsoTimeStamp } from 'iso-time';
import { given, then, useThen, when } from 'test-fns';

import { daoHostFigures } from './daoHostFigures';

const MODEL_FLASH = 'deepseek/deepseek-v4.1-flash';
const MODEL_PRO = 'deepseek/deepseek-v4-pro-0813';

describe('daoHostFigures', () => {
  beforeEach(() => daoHostFigures.del());
  afterAll(() => daoHostFigures.del());

  given('[case1] an empty memory', () => {
    when('[t0] the reads of a host are fetched', () => {
      const reads = useThen('it reads', async () =>
        daoHostFigures.getAll({ model: MODEL_FLASH, tags: ['wafer'] }),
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
        return daoHostFigures.getAll({ model: MODEL_FLASH, tags: ['wafer'] });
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
        return daoHostFigures.getAll({ model: MODEL_FLASH, tags: ['wafer'] });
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
        return daoHostFigures.getAll({ model: MODEL_PRO, tags: ['wafer'] });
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
});
