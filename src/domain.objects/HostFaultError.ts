import { MalfunctionError } from 'helpful-errors';
import { asDurationInWords, type IsoDuration, toMilliseconds } from 'iso-time';

import type { ObservedCall } from './ObservedCall';

/**
 * .what = how one call to openrouter broke in transit, before any reply could be read
 * .why = a body that ends mid-json, a call with no whole body inside its bound, or
 *        a stream the live guard cancelled, is a host that did not serve. the floor
 *        walk steps past it; an ask with no next hop sees it named, never a raw
 *        SyntaxError or a hang
 *
 * .note = body-cut = the reply body ended mid-json; stalled = the host went silent:
 *         no whole body inside the per-hop bound, or no chunk for 15s mid-stream;
 *         latent = no first token by the latency bound plus read time (F18);
 *         crawl = the stream ran under half the speed floor (F19)
 */
export type HostFaultTransport = 'body-cut' | 'stalled' | 'latent' | 'crawl';

/**
 * .what = the headline each transport fault opens its message with
 * .why = a Record, so a new fault fails to compile until it is named here
 */
const asHeadline = (input: {
  fault: HostFaultTransport;
  bound: IsoDuration;
  silentFor: IsoDuration | null;
}): string => {
  const byFault: Record<HostFaultTransport, string> = {
    'body-cut': `openrouter's host ended its reply body mid-json; no reply could be read`,
    stalled:
      input.silentFor === null
        ? `openrouter's host sent no whole reply inside ${asDurationInWords(input.bound)}`
        : `openrouter's host went silent mid-reply, ${(toMilliseconds(input.silentFor) / 1000).toFixed(0)}s with no chunk; the call was cancelled`,
    latent: `openrouter's host sent no first token inside the latency bound; the call was cancelled`,
    crawl: `openrouter's host streamed under half the speed floor; the call was cancelled`,
  };
  return byFault[input.fault];
};

/**
 * .what = the error a transport host fault raises
 * .why = the walk reads `fault` to step past and `observed` to mark the host; a
 *        caller reads the hosts and the bound
 *
 * .note = `observed` holds what a streamed call showed before it ended; null for
 *         a call that never streamed
 */
export class HostFaultError extends MalfunctionError {
  public readonly fault: HostFaultTransport;
  public readonly observed: ObservedCall | null;

  constructor(input: {
    fault: HostFaultTransport;
    tags: string[];
    bound: IsoDuration;
    observed: ObservedCall | null; // null = the call never streamed
    silentFor: IsoDuration | null; // a stall's gap mid-stream; null = the bound ran out, or no stall
  }) {
    const isSlow = input.fault !== 'body-cut';
    super(
      [
        asHeadline({
          fault: input.fault,
          bound: input.bound,
          silentFor: input.silentFor,
        }),
        '',
        isSlow
          ? "fix: add 'floor' to the slug's filters, so the walk steps past a slow or dead host; if answers are slow rather than dead, cap thought (effort on the ask)"
          : "fix: add 'floor' to the slug's filters, so the walk steps past a faulted host, or retry",
      ].join('\n'),
      {
        fault: input.fault,
        tags: input.tags,
        bound: input.bound,
        observed: input.observed,
        hint: isSlow
          ? 'a slow or dead host is bounded here; a slow answer is bounded by a thought cap (effort on the ask)'
          : 'a transport fault on one host; another host may serve',
      },
    );
    this.fault = input.fault;
    this.observed = input.observed;
  }
}
