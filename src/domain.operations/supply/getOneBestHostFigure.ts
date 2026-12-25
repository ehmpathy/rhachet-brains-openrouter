import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';

/**
 * .what = the host whose figure comes nearest a bound, among those that reached its step
 * .why = a bound's fix names the value that admits the best host seen (case=3); a host with
 *        no figure is never the best
 *
 * .note = `best` = 'min' for a figure where lower is better (latency), 'max' where higher is
 */
export const getOneBestHostFigure = (input: {
  reached: OpenRouterEndpoint[];
  read: (
    endpoint: OpenRouterEndpoint,
  ) => { value: number; figure: string } | null;
  best: 'min' | 'max';
}): { tag: string; value: number; figure: string } | null => {
  const [top] = input.reached
    .flatMap((endpoint) => {
      const read = input.read(endpoint);
      return read ? [{ tag: endpoint.tag, ...read }] : [];
    })
    .sort((a, b) =>
      input.best === 'min' ? a.value - b.value : b.value - a.value,
    );
  return top ?? null;
};
