import { type IsoDuration, toMilliseconds } from 'iso-time';

import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import { isHostFaultCancel } from '../../domain.objects/HostFault';
import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import type { SupplyTime } from '../../domain.objects/SupplyTime';
import { READ_TOKENS_PER_SEC } from './READ_TOKENS_PER_SEC';
import { SPEED_JUDGED_MIN_TOKENS } from './SPEED_JUDGED_MIN_TOKENS';

/**
 * .what = the slow threshold's ratio and floor
 * .why = slow = total > max(3 × expected, expected + 3s) (F12)
 */
const SLOW_RATIO = 3;
const SLOW_FLOOR_MS = 3_000;

/**
 * .what = the gap past which a pause counts toward the stall term
 * .why = healthy calls never paused past ~1.4s
 */
const STALL_GAP_MS = 2_000;

/**
 * .what = the length term past which a long ask is named `length`
 * .why = a long answer or a long think is a large brain, never a host fault
 */
const LENGTH_MS = 10_000;

/**
 * .what = a duration's ms, or null where absent
 * .why = the classifier computes in ms; the record holds durations
 */
const asMsOrNull = (input: { duration: IsoDuration | null }): number | null =>
  input.duration === null ? null : toMilliseconds(input.duration);

/**
 * .what = an ask's time record and its cause, from the walk and the served host
 * .why = one pure classifier names why an ask took the time it did (F12)
 *
 * .note = slow → the term that holds the most of the excess; not slow but under
 *         the speed floor → crawl; not slow with a long length term → length;
 *         else within
 */
export const asSupplyTime = (input: {
  served: OpenRouterEndpoint | null;
  attempts: FloorAttempt[];
  tokens: {
    input: number | null;
    output: number | null;
    reason: number | null;
  };
  speedFloorTps: number | null;
  badCallShareAtPick: number; // the served host's share in this process's record (F25)
}): SupplyTime | null => {
  const servedAttempt = [...input.attempts]
    .reverse()
    .find((attempt) => attempt.outcome === 'served');
  const observedServed = servedAttempt?.observed ?? null;
  if (!observedServed) return null;
  const walkMs = input.attempts
    .filter((attempt) => attempt !== servedAttempt)
    .reduce(
      (sum, attempt) =>
        sum + (attempt.observed ? toMilliseconds(attempt.observed.total) : 0),
      0,
    );

  // the expected time: reported p50 latency, the prompt's read, the stream
  const reportedP50Ms = asMsOrNull({
    duration: input.served?.latency.p50 ?? null,
  });
  const reportedTps = input.served?.throughputTps ?? null;
  const readMs = ((input.tokens.input ?? 0) / READ_TOKENS_PER_SEC) * 1000;
  const lengthMs =
    reportedTps && reportedTps > 0
      ? ((input.tokens.output ?? observedServed.outputTokensEst) /
          reportedTps) *
        1000
      : null;
  const expectedMs =
    reportedP50Ms !== null && lengthMs !== null
      ? Math.round(reportedP50Ms + readMs + lengthMs)
      : null;

  // the cause, from observed figures against the expected
  const servedTotalMs = toMilliseconds(observedServed.total);
  const servedWidestGapMs = toMilliseconds(observedServed.widestGap);
  const totalMs = walkMs + servedTotalMs;
  const cause = ((): SupplyTime['cause'] => {
    const isSlow =
      expectedMs !== null &&
      totalMs > Math.max(SLOW_RATIO * expectedMs, expectedMs + SLOW_FLOOR_MS);
    if (isSlow) {
      const firstTokenMs =
        asMsOrNull({ duration: observedServed.firstToken }) ?? 0;
      const gapMs = servedWidestGapMs > STALL_GAP_MS ? servedWidestGapMs : 0;
      const terms: { cause: SupplyTime['cause']; ms: number }[] = [
        { cause: 'walk', ms: walkMs },
        {
          cause: 'latent',
          ms: Math.max(0, firstTokenMs - ((reportedP50Ms ?? 0) + readMs)),
        },
        { cause: 'stalled', ms: gapMs },
        {
          cause: 'crawl',
          ms: Math.max(
            0,
            servedTotalMs - firstTokenMs - gapMs - (lengthMs ?? 0),
          ),
        },
      ];
      const [top] = [...terms].sort((a, b) => b.ms - a.ms);
      return top?.cause ?? 'within';
    }
    const isUnderFloor =
      input.speedFloorTps !== null &&
      observedServed.speedTps !== null &&
      observedServed.outputTokensEst >= SPEED_JUDGED_MIN_TOKENS &&
      observedServed.speedTps < input.speedFloorTps;
    if (isUnderFloor) return 'crawl';
    if (lengthMs !== null && lengthMs >= LENGTH_MS) return 'length';
    return 'within';
  })();

  return {
    reported: input.served
      ? {
          latency: {
            p50: input.served.latency.p50,
            p99: input.served.latency.p99,
          },
          throughputTps: input.served.throughputTps,
          uptimePct: input.served.uptimePct,
        }
      : null,
    estimated: {
      expected: expectedMs === null ? null : { milliseconds: expectedMs },
    },
    observed: {
      total: { milliseconds: Math.round(totalMs) },
      firstToken: observedServed.firstToken,
      speedTps: observedServed.speedTps,
      widestGap: observedServed.widestGap,
      walk: { milliseconds: Math.round(walkMs) },
      tokens: input.tokens,
      // a walk passes a cancel only when the link check blamed the host (F23)
      linkVerdict: input.attempts.some((attempt) => isHostFaultCancel(attempt))
        ? 'host'
        : null,
      badCallShareAtPick: input.badCallShareAtPick,
    },
    cause,
  };
};
