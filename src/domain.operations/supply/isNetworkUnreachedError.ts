/**
 * .what = the error names that mean a fetch never reached its address
 * .why = a network failure (`TypeError`), a timeout, or an abort is the answer the link
 *        check reads; all else is a defect and rethrows
 */
const NAMES_UNREACHED = ['TypeError', 'TimeoutError', 'AbortError'];

/**
 * .what = whether a thrown value is a fetch that never reached its address
 * .why = the link check reads "down" from this, and only this (F23)
 *
 * .note = read by name, never `instanceof`: node's fetch raises its errors in node's
 *         own realm, so they fail `instanceof` in any other (isBodyCutError)
 */
export const isNetworkUnreachedError = (input: { error: unknown }): boolean =>
  typeof input.error === 'object' &&
  input.error !== null &&
  'name' in input.error &&
  NAMES_UNREACHED.includes(String(input.error.name));
