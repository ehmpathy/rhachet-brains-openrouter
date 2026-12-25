import type { IsoDuration } from 'iso-time';

/**
 * .what = how far the sdk's own timer sits past a call's bound
 * .why = the bound must always fire first, so a stall is named by our own race;
 *        the whole-reply call and the streamed hop read one margin
 */
export const SDK_TIMEOUT_MARGIN: IsoDuration = { minutes: 1 };
