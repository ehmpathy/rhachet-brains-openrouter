import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';

/**
 * .what = this read's reported p50 throughput of each host, by tag
 * .why = the slide skip compares a host's reported p50 now with its 30-min high;
 *        each read is kept so the next ask can see the trend (F26)
 */
export const asHostFigureReads = (input: {
  endpoints: OpenRouterEndpoint[];
}): { tag: string; throughputTps: number | null }[] =>
  input.endpoints.map((endpoint) => ({
    tag: endpoint.tag,
    throughputTps: endpoint.throughputTps,
  }));
