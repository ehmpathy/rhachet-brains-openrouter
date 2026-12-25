import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import { isHostFaultCancel } from '../../domain.objects/HostFault';
import type { SupplyTime } from '../../domain.objects/SupplyTime';

/**
 * .what = seconds, to one decimal
 * .why = every line reads time the same way
 */
const asSec = (ms: number | null): string =>
  ms === null ? '—' : `${(ms / 1000).toFixed(1)}s`;

/**
 * .what = the lines a maintainer reads for one ask: each cancel, each skip, and a served ask whose cause is not `within`
 * .why = the maintainer reads lines, not a debug session; each names the host,
 *        its observed figures, and the cause (F11)
 *
 * .note = a `within` ask with no cancel and no skip yields no line
 */
export const asSupplyLogLines = (input: {
  attempts: FloorAttempt[];
  skipped: { tag: string; why: string }[];
  skipsLifted: boolean;
  time: SupplyTime | null;
}): string[] => {
  const cancels = input.attempts
    .filter((attempt) => isHostFaultCancel(attempt))
    .map((attempt) => {
      const observed = attempt.observed;
      return `hop cancelled: ${attempt.tag} · ${attempt.outcome} — observed first token ${asSec(observed?.firstTokenMs ?? null)}, ${observed?.speedTps ?? '—'} tok/s, widest gap ${asSec(observed?.widestGapMs ?? null)} · link: healthy (observed) → next`;
    });
  const skips = input.skipped.map(
    (skip) =>
      `host ${input.skipsLifted ? 'kept, skip lifted (every host would sit out)' : 'skipped'}: ${skip.tag} · ${skip.why}`,
  );
  const slow =
    input.time && input.time.cause !== 'within'
      ? [
          `slow ask: observed ${asSec(input.time.observed.totalMs)} vs expected ${asSec(input.time.estimated.expectedMs)} (estimated) · first token ${asSec(input.time.observed.firstTokenMs)} · ${input.time.observed.speedTps ?? '—'} tok/s · widest gap ${asSec(input.time.observed.widestGapMs)} · cause: ${input.time.cause}`,
        ]
      : [];
  return [...cancels, ...skips, ...slow];
};
