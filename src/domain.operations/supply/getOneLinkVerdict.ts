import { toMilliseconds } from 'iso-time';

/**
 * .what = the two addresses the link check reads
 * .why = openrouter's own api, and a neutral host on a separate network; any
 *        http answer from either proves that path is up (R5)
 */
const LINK_ADDRESSES = {
  openrouter: 'https://openrouter.ai/api/v1/models',
  neutral: 'https://www.cloudflare.com/cdn-cgi/trace',
} as const;

/**
 * .what = how long each address gets to answer
 * .why = a healthy path answers in well under a second; 5s spares a slow one
 */
const LINK_TIMEOUT = { seconds: 5 } as const;

/**
 * .what = whether one address answers at all within the timeout
 * .why = any http status proves the path; only a network failure or a timeout
 *        reads as down
 */
const isAddressUp = async (input: {
  url: string;
  fetchFn: typeof fetch;
}): Promise<boolean> => {
  try {
    await input.fetchFn(input.url, {
      method: 'HEAD',
      signal: AbortSignal.timeout(toMilliseconds(LINK_TIMEOUT)),
    });
    return true;
  } catch (error) {
    // a network failure or a timeout never reached the address: that is the answer
    // .note = read by name, never `instanceof`: node's fetch raises its errors in
    //         node's own realm, so they fail `instanceof` in any other (isBodyCutError)
    const name =
      typeof error === 'object' && error !== null && 'name' in error
        ? error.name
        : null;
    const isUnreached = ['TypeError', 'TimeoutError', 'AbortError'].includes(
      String(name),
    );
    if (isUnreached) return false;
    throw error;
  }
};

/**
 * .what = which layer failed a cancelled call: the supplier host, openrouter, or the caller's network
 * .why = a cancel must never blame a host for the caller's own wifi, nor for
 *        openrouter's edge (F23)
 *
 * .note = openrouter up → the host is at fault, whatever the neutral host says
 */
export const getOneLinkVerdict = async (
  _input: Record<string, never>,
  context: { fetchFn: typeof fetch },
): Promise<'host' | 'openrouter' | 'caller-network'> => {
  const [openrouterUp, neutralUp] = await Promise.all([
    isAddressUp({ url: LINK_ADDRESSES.openrouter, fetchFn: context.fetchFn }),
    isAddressUp({ url: LINK_ADDRESSES.neutral, fetchFn: context.fetchFn }),
  ]);
  if (openrouterUp) return 'host';
  if (neutralUp) return 'openrouter';
  return 'caller-network';
};
