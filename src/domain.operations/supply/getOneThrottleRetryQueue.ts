import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { THROTTLE_ATTEMPTS_MIN } from './THROTTLE_ATTEMPTS_MIN';

/**
 * .what = the hosts a throttled walk sends to again, best ranked first
 * .why = a throttled walk owes 3 sends in all (F22); the retry tops up the sends
 *        already made, from the head of the ranked list
 */
export const getOneThrottleRetryQueue = (input: {
  qualified: OpenRouterEndpoint[];
  attempts: FloorAttempt[];
}): OpenRouterEndpoint[] => {
  const sendsOwed = Math.max(0, THROTTLE_ATTEMPTS_MIN - input.attempts.length);
  return input.qualified.slice(0, sendsOwed);
};
