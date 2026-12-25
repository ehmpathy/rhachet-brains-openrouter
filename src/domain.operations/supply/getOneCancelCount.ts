import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import { isHostFaultCancel } from '../../domain.objects/HostFault';

/**
 * .what = how many hops of a floor walk the live guard or the bound cancelled
 * .why = each cancel re-sends the whole prompt to the next host, so the walk gives
 *        one fallback after a cancel, never more (F22); its exhausted error names
 *        how many it cancelled
 */
export const getOneCancelCount = (input: {
  attempts: FloorAttempt[];
}): number =>
  input.attempts.filter((attempt) => isHostFaultCancel(attempt)).length;
