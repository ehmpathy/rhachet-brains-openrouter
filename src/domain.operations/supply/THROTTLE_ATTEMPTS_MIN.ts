/**
 * .what = how many sends a throttled walk owes before it gives up
 * .why = a 429 never bills, so a generous retry is free; a model with fewer than
 *        3 qualified hosts still gets 3 sends (F22)
 */
export const THROTTLE_ATTEMPTS_MIN = 3;
