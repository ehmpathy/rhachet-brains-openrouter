import type { IsoDuration } from 'iso-time';

/**
 * .what = how long a throttled walk waits when openrouter sends no `retry-after`
 * .why = a 429 with no `retry-after` still owes a pause before the next send;
 *        one second is short enough to stay unseen, long enough to not hammer
 */
export const RETRY_AFTER_DEFAULT: IsoDuration = { seconds: 1 };
