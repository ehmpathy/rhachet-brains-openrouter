import { asIsoTimeStamp } from 'iso-time';
import { given, then, useThen, when } from 'test-fns';

import type { HostCallMark } from '../../domain.objects/HostCallMark';
import { daoHostRecord } from './daoHostRecord';

const MODEL_FLASH = 'deepseek/deepseek-v4.1-flash';
const MODEL_PRO = 'deepseek/deepseek-v4-pro-0813';

const genMark = (input: Partial<HostCallMark>): HostCallMark => ({
  model: MODEL_FLASH,
  tag: 'wafer',
  at: asIsoTimeStamp('2026-12-25T12:00:00.000Z'),
  bad: false,
  speedTps: 80,
  ...input,
});

/**
 * .what = the moment each read is judged against
 * .why = the marks sit at 10:30 – 12:01; as of 12:05 each kept mark is inside the 2-hour window
 */
const AS_OF = asIsoTimeStamp('2026-12-25T12:05:00.000Z');

describe('daoHostRecord', () => {
  beforeEach(() => daoHostRecord.del());
  afterAll(() => daoHostRecord.del());

  given('[case1] an empty record', () => {
    when('[t0] the marks of a host are read', () => {
      const marks = useThen('it reads', async () =>
        daoHostRecord.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: AS_OF,
        }),
      );
      then('the host holds no mark', () => {
        expect(marks).toEqual({ wafer: [] });
      });
    });
  });

  given('[case2] two marks set on one host', () => {
    when('[t0] the marks are read back', () => {
      const marks = useThen('it reads', async () => {
        daoHostRecord.set({ mark: genMark({ bad: true, speedTps: null }) });
        daoHostRecord.set({
          mark: genMark({ at: asIsoTimeStamp('2026-12-25T12:01:00.000Z') }),
        });
        return daoHostRecord.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: AS_OF,
        });
      });
      then('both marks round trip, in the order set', () => {
        expect(marks).toEqual({
          wafer: [
            genMark({ bad: true, speedTps: null }),
            genMark({ at: asIsoTimeStamp('2026-12-25T12:01:00.000Z') }),
          ],
        });
      });
    });
  });

  given('[case3] a mark older than 2 hours when a new one lands', () => {
    when('[t0] the marks are read back', () => {
      const marks = useThen('it reads', async () => {
        daoHostRecord.set({
          mark: genMark({ at: asIsoTimeStamp('2026-12-25T10:00:00.000Z') }),
        });
        daoHostRecord.set({
          mark: genMark({ at: asIsoTimeStamp('2026-12-25T10:30:00.000Z') }),
        });
        daoHostRecord.set({
          mark: genMark({ at: asIsoTimeStamp('2026-12-25T12:00:01.000Z') }),
        });
        return daoHostRecord.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: AS_OF,
        });
      });
      then('the old mark is dropped and the newer ones kept', () => {
        expect(marks.wafer?.map((mark) => mark.at)).toEqual([
          asIsoTimeStamp('2026-12-25T10:30:00.000Z'),
          asIsoTimeStamp('2026-12-25T12:00:01.000Z'),
        ]);
      });
    });
  });

  given('[case4] marks for one tag on two models, and two tags', () => {
    when('[t0] one model is read', () => {
      const marks = useThen('it reads', async () => {
        daoHostRecord.set({
          mark: genMark({ model: MODEL_FLASH, tag: 'wafer' }),
        });
        daoHostRecord.set({
          mark: genMark({ model: MODEL_PRO, tag: 'wafer', bad: true }),
        });
        daoHostRecord.set({
          mark: genMark({ model: MODEL_FLASH, tag: 'phala' }),
        });
        return daoHostRecord.getAll({
          model: MODEL_PRO,
          tags: ['wafer', 'phala'],
          asOf: AS_OF,
        });
      });
      then('only that model’s marks are returned, per tag', () => {
        expect(marks).toEqual({
          wafer: [genMark({ model: MODEL_PRO, tag: 'wafer', bad: true })],
          phala: [],
        });
      });
    });
  });

  given('[case5] a record with marks', () => {
    when('[t0] the record is deleted', () => {
      const marks = useThen('it reads', async () => {
        daoHostRecord.set({ mark: genMark({}) });
        daoHostRecord.del();
        return daoHostRecord.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: AS_OF,
        });
      });
      then('no mark remains', () => {
        expect(marks).toEqual({ wafer: [] });
      });
    });
  });
  given('[case6] a record with one mark, read by a caller', () => {
    when('[t0] the caller mutates the array it was handed', () => {
      const marks = useThen('it reads', async () => {
        daoHostRecord.set({ mark: genMark({}) });
        const handed = daoHostRecord.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: AS_OF,
        });
        handed.wafer?.push(genMark({ bad: true })); // .note = deliberate mutation: the hazard under test
        handed.wafer?.reverse(); // .note = deliberate mutation: the hazard under test
        return daoHostRecord.getAll({
          model: MODEL_FLASH,
          tags: ['wafer'],
          asOf: AS_OF,
        });
      });
      then('the store is unchanged', () => {
        expect(marks).toEqual({ wafer: [genMark({})] });
      });
    });
  });
});
