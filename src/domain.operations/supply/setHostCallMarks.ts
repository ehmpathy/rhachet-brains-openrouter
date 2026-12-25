import { now } from 'iso-time';

import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import type { DaoHostRecord } from './daoHostRecord';
import { getAllHostCallMarks } from './getAllHostCallMarks';

/**
 * .what = records each hop's mark in this process's host record, for the hops that grade
 * .why = every call's outcome feeds the host record (F25): the admitted set marks
 *        each host it drops, as the floor walk marks each hop
 *
 * .note = a hop that grades `none` (a refusal, a cut body) leaves no mark
 */
export const setHostCallMarks = (
  input: {
    model: string;
    attempts: FloorAttempt[];
    speedFloorTps: number | null;
  },
  context: { daoHostRecord: Pick<DaoHostRecord, 'set'> },
): void => {
  // derive each hop's mark, then record each
  const marks = getAllHostCallMarks({
    attempts: input.attempts,
    model: input.model,
    at: now({ precision: 'milli.x10^-3' }),
    speedFloorTps: input.speedFloorTps,
  });
  marks.forEach((mark) => context.daoHostRecord.set({ mark }));
};
