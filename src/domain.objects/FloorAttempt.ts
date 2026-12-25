import type { HostFault } from './HostFault';
import type { ObservedCall } from './ObservedCall';

/**
 * .what = one hop of the floor walk, and how it ended
 * .why = the caller audits the walk: which admits were tried, in what order, and why
 *        each was left. the admitted set reports its hops in the same shape
 *
 * .note = served = the host answered; each other outcome is a `HostFault`, named there
 * .note = `observed` holds what the streamed call showed; null for a hop that
 *         never streamed (a throttle, a refusal, a hop of the admitted set)
 */
export type FloorAttempt = {
  tag: string;
  outcome: 'served' | HostFault;
  observed: ObservedCall | null;
};
