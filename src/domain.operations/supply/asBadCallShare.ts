import type { getOneHostView } from './getOneHostView';

/**
 * .what = the prior of good calls a bad-call share holds
 * .why = a fixed prior lets the share fall toward 0 as a host's counts decay (F25)
 */
const RANK_PRIOR_GOOD = 2;

/**
 * .what = a host's observed bad-call share: bad ÷ (bad + good + 2), on decayed counts
 * .why = the rank prices a host by it, and the ask's time record names it for the
 *        host that served, so a reader sees why that host went first (F25)
 *
 * .note = a host with no record reads 0
 */
export const asBadCallShare = (input: {
  view: ReturnType<typeof getOneHostView>;
}): number =>
  input.view.badDecayed /
  (input.view.badDecayed + input.view.goodDecayed + RANK_PRIOR_GOOD);
