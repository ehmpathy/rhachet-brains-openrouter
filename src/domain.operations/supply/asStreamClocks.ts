import { toMilliseconds } from 'iso-time';

import {
  asSpeedFloorTps,
  SUPPLY_PERCENTILES,
  type SupplyFilters,
} from './asSupplyFilters';

/**
 * .what = the read rate a long prompt is allowed before its first token
 * .why = measured at 228k tokens: 2.5s · 4.8s · 10s on three hosts, ~23k to
 *        ~90k tok/s; 10k is a 2× margin under the slowest (F18)
 */
const READ_TOKENS_PER_SEC = 10_000;

/**
 * .what = the silence after a first token that ends a call
 * .why = crawled calls paused 3–22s; 15s ends a hung call and keeps the most
 *        that would still finish (F20)
 */
const STALL = { seconds: 15 } as const;

/**
 * .what = the output window the crawl clock reads before it judges speed
 * .why = 2s holds ~40 tokens at a healthy rate vs ~200 at a fast one (F19)
 */
const CRAWL_PROBE = { seconds: 2 } as const;

/**
 * .what = the share of the expected output past which a crawl is never cancelled
 * .why = a long answer near done is never thrown away (F19)
 */
const CRAWL_MARK = 0.15;

/**
 * .what = the expected output length when the ask sets no `max_tokens`
 * .why = the crawl mark needs a length to take 15% of
 */
const EXPECTED_OUTPUT_TOKENS_DEFAULT = 2_000;

/**
 * .what = the limits the live guard holds one call to
 * .why = each clock reads the slug's own words, so the call is held to the same
 *        numbers the preflight checked (F18, F19, F20)
 *
 * .note = a slug with no latency word has no latent clock; one with no speed
 *         word has no crawl clock; the stall clock always runs
 */
export const asStreamClocks = (input: {
  filters: SupplyFilters;
  tokensInput: number;
  maxTokens: number | null;
}): {
  latentMs: number | null;
  crawlFloorTps: number | null;
  crawlProbeMs: number;
  crawlMarkTokens: number;
  stallMs: number;
} => {
  // the latent bound: p99 when written, else the highest percentile written
  const latencyBoundSec =
    [...SUPPLY_PERCENTILES]
      .reverse()
      .map((percentile) => input.filters.latencyMaxSec[percentile])
      .find((sec): sec is number => sec !== null) ?? null;
  const readMs = toMilliseconds({
    seconds: input.tokensInput / READ_TOKENS_PER_SEC,
  });

  // the crawl floor: half the slug's slowest speed word (F19, ruled)
  const speedFloorTps = asSpeedFloorTps({ filters: input.filters });

  return {
    latentMs:
      latencyBoundSec === null
        ? null
        : toMilliseconds({ seconds: latencyBoundSec }) + readMs,
    crawlFloorTps: speedFloorTps === null ? null : speedFloorTps / 2,
    crawlProbeMs: toMilliseconds(CRAWL_PROBE),
    crawlMarkTokens:
      (input.maxTokens ?? EXPECTED_OUTPUT_TOKENS_DEFAULT) * CRAWL_MARK,
    stallMs: toMilliseconds(STALL),
  };
};
