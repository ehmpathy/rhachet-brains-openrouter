import type { IsoTimeStamp } from 'iso-time';

import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import type { HostCallMark } from '../../domain.objects/HostCallMark';
import { asCallMarkGrade } from './asCallMarkGrade';

/**
 * .what = the mark one hop leaves in this process's host record, if any
 * .why = the record skip, the rank, and the `speed.pN` words read these marks (F25);
 *        a hop that grades `none` leaves no mark
 *
 * .note = `speedTps` is the observed speed of a served call; null for a fault, and
 *         for a serve that streamed naught to observe
 */
export const asHostCallMark = (input: {
  attempt: FloorAttempt;
  model: string;
  at: IsoTimeStamp;
  speedFloorTps: number | null;
}): HostCallMark | null => {
  // grade the hop; a hop with no grade leaves no mark
  const grade = asCallMarkGrade({
    attempt: input.attempt,
    speedFloorTps: input.speedFloorTps,
  });
  if (grade === 'none') return null;

  // the mark: bad or good, and the speed a served call showed
  return {
    model: input.model,
    tag: input.attempt.tag,
    at: input.at,
    bad: grade === 'bad',
    speedTps:
      input.attempt.outcome === 'served'
        ? (input.attempt.observed?.speedTps ?? null)
        : null,
  };
};
