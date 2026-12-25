import { type IsoDuration, toMilliseconds } from 'iso-time';

import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import { isHostFaultCancel } from '../../domain.objects/HostFault';
import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import type { SupplyTime } from '../../domain.objects/SupplyTime';
import { asObservedPhrase } from './asObservedPhrase';

/**
 * .what = seconds, to one decimal
 * .why = every line reads time the same way
 */
const asSec = (duration: IsoDuration | null): string =>
  duration === null ? '—' : `${(toMilliseconds(duration) / 1000).toFixed(1)}s`;

/**
 * .what = a host's reported figures, as one phrase labeled reported
 * .why = a cancel line sets what openrouter reported beside what the call showed,
 *        so the gap between the two reads at a glance (F16)
 */
const asReportedPhrase = (input: {
  endpoint: OpenRouterEndpoint | null;
}): string => {
  const { endpoint } = input;
  if (!endpoint) return 'reported —';
  return `reported first token p90 ${asSec(endpoint.latency.p90)} p99 ${asSec(endpoint.latency.p99)}, p50 ${endpoint.throughputTps ?? '—'} tok/s`;
};

/**
 * .what = the lines a maintainer reads for one ask: each cancel, each skip, and a served ask whose cause is not `within`
 * .why = the maintainer reads lines, not a debug session; each names the host,
 *        its observed figures, and the cause (F11)
 *
 * .note = a `within` ask with no cancel and no skip yields no line
 */
export const asSupplyLogLines = (input: {
  attempts: FloorAttempt[];
  endpoints: OpenRouterEndpoint[]; // each host's reported figures, set beside what was observed
  skipped: { tag: string; why: string }[];
  skipsLifted: boolean;
  time: SupplyTime | null;
}): string[] => {
  const cancels = input.attempts
    .filter((attempt) => isHostFaultCancel(attempt))
    .map((attempt) => {
      return `hop cancelled: ${attempt.tag} · ${attempt.outcome} — ${asObservedPhrase({ observed: attempt.observed })} · ${asReportedPhrase({ endpoint: input.endpoints.find((e) => e.tag === attempt.tag) ?? null })} · link: healthy (observed) → next`;
    });
  const skips = input.skipped.map(
    (skip) =>
      `host ${input.skipsLifted ? 'kept, skip lifted (every host would sit out)' : 'skipped'}: ${skip.tag} · ${skip.why}`,
  );
  const slow =
    input.time && input.time.cause !== 'within'
      ? [
          `slow ask: observed ${asSec(input.time.observed.total)} vs expected ${asSec(input.time.estimated.expected)} (estimated) · first token ${asSec(input.time.observed.firstToken)} · ${input.time.observed.speedTps ?? '—'} tok/s · widest gap ${asSec(input.time.observed.widestGap)} · cause: ${input.time.cause}`,
        ]
      : [];
  return [...cancels, ...skips, ...slow];
};
