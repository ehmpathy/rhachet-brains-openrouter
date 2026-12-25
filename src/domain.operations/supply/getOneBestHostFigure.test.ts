import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { getOneBestHostFigure } from './getOneBestHostFigure';

const asEndpoint = (input: {
  tag: string;
  tps: number | null;
}): OpenRouterEndpoint => ({
  providerName: input.tag,
  tag: input.tag,
  quantization: null,
  supportedParameters: [],
  pricePromptUsdPerToken: 0.0000001,
  priceCompletionUsdPerToken: 0.0000005,
  throughputTps: input.tps,
  maxCompletionTokens: null,
  latency: { p50: null, p75: null, p90: null, p99: null },
  uptimePct: { last5m: null, last30m: null },
  zdr: true,
});

const REACHED = [
  asEndpoint({ tag: 'slow', tps: 30 }),
  asEndpoint({ tag: 'quick', tps: 90 }),
  asEndpoint({ tag: 'unmeasured', tps: null }),
];
const readTps = (endpoint: OpenRouterEndpoint) =>
  endpoint.throughputTps === null
    ? null
    : {
        value: endpoint.throughputTps,
        figure: `p50 ${endpoint.throughputTps}tps`,
      };

describe('getOneBestHostFigure', () => {
  test('higher-is-better picks the highest figure', () => {
    expect(
      getOneBestHostFigure({ reached: REACHED, read: readTps, best: 'max' })
        ?.tag,
    ).toEqual('quick');
  });
  test('lower-is-better picks the lowest figure', () => {
    expect(
      getOneBestHostFigure({ reached: REACHED, read: readTps, best: 'min' })
        ?.tag,
    ).toEqual('slow');
  });
  test('no host with a figure → null', () => {
    expect(
      getOneBestHostFigure({
        reached: [REACHED[2]!],
        read: readTps,
        best: 'max',
      }),
    ).toEqual(null);
  });
});
