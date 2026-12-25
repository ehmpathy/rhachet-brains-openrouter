import type { FloorAttempt } from '../../domain.objects/FloorAttempt';

/**
 * .what = the widest gap a served call may hold and still count as good
 * .why = healthy calls never paused past ~1.4s; crawled calls paused 3–22s (F25)
 */
const GAP_BAD_MS = 3_000;

/**
 * .what = the output a served call needs before its speed is judged
 * .why = a short reply's speed is noise: two chunks a beat apart read slow
 */
const SPEED_JUDGED_MIN_TOKENS = 50;

/**
 * .what = how one hop grades in the host record: bad, good, or no mark
 * .why = the record skip and the rank read bad calls: a quality cancel, a served
 *        call under the slug's speed floor, a served call with a gap over 3s, a
 *        failed or prose reply, or a throttle (F25)
 *
 * .note = a refusal (404) is openrouter's stale list, never the host's fault, so
 *         it leaves no mark
 */
export const asCallMarkGrade = (input: {
  attempt: FloorAttempt;
  speedFloorTps: number | null;
}): 'bad' | 'good' | 'none' => {
  const { attempt } = input;
  if (attempt.outcome === 'refused') return 'none';
  if (attempt.outcome !== 'served') return 'bad';
  const observed = attempt.observed;
  if (!observed) return 'good';
  if (observed.widestGapMs > GAP_BAD_MS) return 'bad';
  const isSpeedJudged =
    input.speedFloorTps !== null &&
    observed.speedTps !== null &&
    observed.outputTokensEst >= SPEED_JUDGED_MIN_TOKENS;
  if (isSpeedJudged && (observed.speedTps ?? 0) < (input.speedFloorTps ?? 0))
    return 'bad';
  return 'good';
};
