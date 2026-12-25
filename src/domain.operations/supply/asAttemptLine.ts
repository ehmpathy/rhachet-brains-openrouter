import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import {
  type HostFault,
  isHostFaultCancel,
} from '../../domain.objects/HostFault';
import { asObservedPhrase } from './asObservedPhrase';

/**
 * .what = every hop outcome name, as a closed set
 * .why = a Record is total, so a new outcome fails to compile until the column counts it
 */
const OUTCOMES: Record<HostFault | 'served', true> = {
  served: true,
  throttled: true,
  refused: true,
  failed: true,
  prose: true,
  empty: true,
  'body-cut': true,
  stalled: true,
  latent: true,
  crawl: true,
};

/**
 * .what = the outcome column width: the longest outcome name
 * .why = derived from the set, so a longer new name never breaks the column
 */
const OUTCOME_COLUMN = Math.max(
  ...Object.keys(OUTCOMES).map((name) => name.length),
);

/**
 * .what = one hop's line in a refusal table: its outcome, its tag, and, for a cancel, its observed figures
 * .why = the exhausted error and the link-layer refusal list hops one way; a cancel names the figures
 *        that ended it (F16), any other fault its outcome alone
 */
export const asAttemptLine = (input: { attempt: FloorAttempt }): string => {
  const { attempt } = input;
  const figures =
    attempt.observed && isHostFaultCancel(attempt)
      ? ` · ${asObservedPhrase({ observed: attempt.observed })}`
      : '';
  return `  ${attempt.outcome.padEnd(OUTCOME_COLUMN)} ${attempt.tag}${figures}`;
};
