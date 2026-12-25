import type { HostFaultTransport } from '../../domain.objects/HostFaultError';
import type { getOneStreamClockVerdict } from './getOneStreamClockVerdict';

/**
 * .what = the fault a fired stream names: the bound, else the clock that fired
 * .why = the per-hop bound is a dead host whatever the clocks say, so it reads
 *        `stalled`; a clock that fired names itself (F18, F19, F20, F30)
 */
export const asStreamFault = (input: {
  verdict: ReturnType<typeof getOneStreamClockVerdict>;
  isBoundHit: boolean;
}): HostFaultTransport => {
  if (input.isBoundHit) return 'stalled';
  return input.verdict.fire ?? 'stalled';
};
