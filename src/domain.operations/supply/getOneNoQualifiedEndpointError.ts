import { ConstraintError } from 'helpful-errors';
import { type IsoDuration, toMilliseconds } from 'iso-time';

import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import type { SupplySort } from '../../domain.objects/SupplySort';
import {
  SUPPLY_PERCENTILES,
  type SupplyFilters,
  type SupplyPercentile,
} from './asSupplyFilters';

/**
 * .what = the heading of the refusal table, in the order its rows rank
 * .why = under `sort=throughput` the rows run fastest first, so the heading says so
 */
const asVerdictTableHeading = (input: { sort: SupplySort | null }): string =>
  input.sort === 'throughput'
    ? 'each endpoint, fastest first, its reported figures, and the promise it fails:'
    : 'each endpoint, cheapest input rate first, its reported figures, and the promise it fails:';

/**
 * .what = an endpoint's reported figures, in one short cell
 * .why = a refusal row shows each host's speed, latency, and uptime beside the
 *        promise it failed, so the caller sees how far off it sat
 */
const asFiguresCell = (input: { endpoint: OpenRouterEndpoint }): string => {
  const { endpoint } = input;
  const asSec = (duration: IsoDuration | null): string =>
    duration === null
      ? '—'
      : `${(toMilliseconds(duration) / 1000).toFixed(1)}s`;
  const tps = endpoint.throughputTps;
  const up5m = endpoint.uptimePct.last5m;
  return [
    `p50 ${tps === null ? '—' : `${tps}tps`}`,
    `ttft p90 ${asSec(endpoint.latency.p90)} p99 ${asSec(endpoint.latency.p99)}`,
    `up5m ${up5m === null ? '—' : `${up5m.toFixed(1)}%`}`,
  ].join(' · ');
};

/**
 * .what = the percentile a refusal judges "fastest" by: the highest the slug bounds, else p50
 * .why = the fastest host is the one nearest the caller's own latency word
 */
const asLatencyPercentileJudged = (input: {
  filters: SupplyFilters;
}): SupplyPercentile =>
  [...SUPPLY_PERCENTILES]
    .reverse()
    .find((percentile) => input.filters.latencyMaxSec[percentile] !== null) ??
  'p50';

/**
 * .what = the line that names the fastest endpoint seen, by reported time to first token
 * .why = a refusal names how near the best host came to the bound (issue #11), so the
 *        caller can see what a looser word would admit
 *
 * .note = an endpoint with no reported figure is never the fastest; none at all → no line
 */
const asFastestSeenLine = (input: {
  filters: SupplyFilters;
  verdicts: { endpoint: OpenRouterEndpoint }[];
}): string[] => {
  const percentile = asLatencyPercentileJudged(input);
  const [fastest] = input.verdicts
    .map((v) => ({
      endpoint: v.endpoint,
      latency: v.endpoint.latency[percentile],
    }))
    .flatMap((v) =>
      v.latency === null
        ? []
        : [{ endpoint: v.endpoint, ms: toMilliseconds(v.latency) }],
    )
    .sort((a, b) => a.ms - b.ms);
  if (!fastest) return [];
  return [
    `fastest first token seen: ${fastest.endpoint.tag}, ${percentile} ${(fastest.ms / 1000).toFixed(1)}s (reported)`,
    '',
  ];
};

/**
 * .what = one row of the refusal table: an endpoint, its input rate, its figures, the promise it fails
 * .why = case=4 owes the caller each endpoint and why it lost, in rank order
 */
const asVerdictRow = (input: {
  endpoint: OpenRouterEndpoint;
  failed: string | null;
}): string => {
  const ratePerMillion = input.endpoint.pricePromptUsdPerToken * 1e6;
  const rate = Number.isFinite(ratePerMillion)
    ? `$${Number(ratePerMillion.toPrecision(3))}/M`
    : 'no rate';
  return `  ${rate.padEnd(10)} ${input.endpoint.tag.padEnd(28)} ${asFiguresCell(input).padEnd(48)} ✗ ${input.failed}`;
};

/**
 * .what = the error for a filtered ask where no endpoint keeps every promise
 * .why = the caller sees each promise's toll, each endpoint and the promise it
 *        failed, and the fix of the step that emptied the set; no call is sent
 */
export const getOneNoQualifiedEndpointError = (input: {
  model: string;
  filters: SupplyFilters;
  funnel: { promise: string; left: number }[];
  verdicts: { endpoint: OpenRouterEndpoint; failed: string | null }[];
  fix: string; // the fix of the check that emptied the funnel
}): ConstraintError<{ model: string; filters: SupplyFilters }> =>
  new ConstraintError(
    [
      `no endpoint of ${input.model} keeps every promise. no call was sent.`,
      '',
      ...input.funnel.map(
        (f) => `  ${String(f.left).padStart(3)} ← ${f.promise}`,
      ),
      '',
      asVerdictTableHeading({ sort: input.filters.sort }),
      ...input.verdicts.map(asVerdictRow),
      '',
      ...asFastestSeenLine(input),
      input.fix,
    ].join('\n'),
    { model: input.model, filters: input.filters },
  );
