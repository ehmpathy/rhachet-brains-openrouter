import type { IsoTimeStamp } from 'iso-time';

import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import type { HostCallMark } from '../../domain.objects/HostCallMark';
import { asHostCallMark } from './asHostCallMark';

/**
 * .what = the marks a set of hops leaves in the host record, one per hop that grades
 * .why = a hop that grades `none` (a refusal, a cut body) leaves no mark (F25); the
 *        writer then records each mark this returns, and no other
 */
export const getAllHostCallMarks = (input: {
  attempts: FloorAttempt[];
  model: string;
  at: IsoTimeStamp;
  speedFloorTps: number | null;
}): HostCallMark[] =>
  input.attempts.flatMap((attempt) => {
    const mark = asHostCallMark({
      attempt,
      model: input.model,
      at: input.at,
      speedFloorTps: input.speedFloorTps,
    });
    return mark ? [mark] : [];
  });
