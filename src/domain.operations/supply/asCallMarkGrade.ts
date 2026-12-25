import { toMilliseconds } from 'iso-time';

import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import { isHostFaultCancel } from '../../domain.objects/HostFault';
import { SPEED_JUDGED_MIN_TOKENS } from './SPEED_JUDGED_MIN_TOKENS';

/**
 * .what = the widest gap a served call may hold and still count as good
 * .why = healthy calls never paused past ~1.4s; crawled calls paused 3–22s (F25)
 */
const GAP_BAD_MS = 3_000;

/**
 * .what = how one hop grades in the host record: bad, good, or no mark
 * .why = the record skip and the rank read bad calls, exactly as ruled (F25): a
 *        quality cancel, a throttle, a served call under the slug's speed floor, or
 *        a served call with a gap over 3s
 *
 * .note = every other fault leaves no mark: a refusal (404) is openrouter's stale
 *         list; prose and empty replies are quarantined by their own 7-day memory;
 *         a failed reply and a cut body step on and are forgotten with the ask
 */
export const asCallMarkGrade = (input: {
  attempt: FloorAttempt;
  speedFloorTps: number | null;
}): 'bad' | 'good' | 'none' => {
  const { attempt } = input;
  if (isHostFaultCancel(attempt) || attempt.outcome === 'throttled')
    return 'bad';
  if (attempt.outcome !== 'served') return 'none';
  const observed = attempt.observed;
  if (!observed) return 'good';
  if (toMilliseconds(observed.widestGap) > GAP_BAD_MS) return 'bad';
  const isSpeedJudged =
    input.speedFloorTps !== null &&
    observed.speedTps !== null &&
    observed.outputTokensEst >= SPEED_JUDGED_MIN_TOKENS;
  if (isSpeedJudged && (observed.speedTps ?? 0) < (input.speedFloorTps ?? 0))
    return 'bad';
  return 'good';
};
