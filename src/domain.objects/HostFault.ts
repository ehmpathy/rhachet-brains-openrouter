import type { HostFaultTransport } from './HostFaultError';

/**
 * .what = every way one host can fail an ask: the outcomes a supply path steps past
 * .why = one name for "this host did not serve", so the walk, the admitted set, the
 *        cache proofs, and the refusal all read one closed set
 *
 * .note = throttled = a 429; refused = a 404, openrouter could not reach the host;
 *         failed = the host failed this ask: a 200 that failed mid-reply (`isReplyFailed`),
 *         its own 400 (marked by openrouter), or a 502/503/504;
 *         prose = the host answered prose where a json schema was owed (`isReplyJsonIgnored`);
 *         empty = the host ended a json ask with no content (`isReplyEmptyWhereJsonOwed`);
 *         body-cut, stalled, latent, crawl = the transport faults (`HostFaultError`)
 */
export type HostFault =
  | 'throttled'
  | 'refused'
  | 'failed'
  | 'prose'
  | 'empty'
  | HostFaultTransport;

/**
 * .what = the faults that end a call the host had already begun to bill: a cancel
 * .why = each re-sends the whole prompt to the next host, so a walk gives one
 *        fallback after a cancel, never more (F22); and each runs the link check
 *        first, so no host is blamed for the caller's network (F23)
 *
 * .note = latent = no first token by the latency bound plus read time;
 *         crawl = the stream ran under half the speed floor;
 *         stalled = the host went silent: no chunk for 15s, or no whole reply
 *         inside the per-hop bound
 */
export const HOST_FAULTS_CANCEL = ['latent', 'crawl', 'stalled'] as const;
export type HostFaultCancel = (typeof HOST_FAULTS_CANCEL)[number];

/**
 * .what = whether a hop outcome is a cancel
 * .why = the walk's fallback cap, the link check, and the log lines read one set
 */
export const isHostFaultCancel = (input: {
  outcome: string;
}): input is { outcome: HostFaultCancel } =>
  HOST_FAULTS_CANCEL.some((fault) => fault === input.outcome);
