import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import type { SupplySort } from '../../domain.objects/SupplySort';
import {
  SUPPLY_PERCENTILES,
  type SupplyFilters,
  type SupplySpeedTailPercentile,
} from './asSupplyFilters';
import type { HostFigureRead } from './daoHostFigures';
import { getOneHostSlide } from './getOneHostSlide';
import type { getOneHostView } from './getOneHostView';
import { getOneNoQualifiedEndpointError } from './getOneNoQualifiedEndpointError';

/**
 * .what = what this process's own calls say about one host
 * .why = the speed tail words, the record skip, and the rank read it
 */
type HostView = ReturnType<typeof getOneHostView>;

/**
 * .what = how many observed calls a host needs before `speed.pN` reads them
 * .why = below 10, a tenth percentile is one call; the reported p50 stands in (F24)
 */
const OBSERVED_CALLS_MIN = 10;

/**
 * .what = how many bad calls inside the record window skip a host
 * .why = one bad call is a blip; a second inside 15 min is a pattern (F25)
 */
const RECORD_SKIP_BAD_MIN = 2;

/**
 * .what = the prior of good calls the rank's bad-call share holds
 * .why = a fixed prior lets the share fall toward 0 as a host's counts decay (F25)
 */
const RANK_PRIOR_GOOD = 2;

/**
 * .what = an empty host view
 * .why = a host this process never called carries no marks
 */
const HOST_VIEW_NONE: HostView = {
  badWithinWindow: 0,
  badDecayed: 0,
  goodDecayed: 0,
  speedsTps: [],
};

/**
 * .what = is this endpoint tag in a usa region
 * .why = a provider's domicile is not its datacenter; only a region tag
 *        (`provider/us`, `provider/us-east`) qualifies, never a base tag
 *
 * .note = only the `us` form openrouter publishes (F1); an unseen `usa` part is
 *         not assumed to name the same region
 */
const isUsaTag = (input: { tag: string }): boolean =>
  input.tag
    .split('/')
    .slice(1)
    .some((part) => /^us(-|$)/.test(part));

/**
 * .what = an endpoint's estimated input charge for this ask, in usd
 * .why = the floor ranks by input cost alone (F20, wisher ruled); output rates
 *        never move the rank
 */
const getOneEndpointCostEstimate = (input: {
  endpoint: OpenRouterEndpoint;
  tokens: { input: number };
}): number => input.tokens.input * input.endpoint.pricePromptUsdPerToken;

/**
 * .what = a cost the sort can order; an unpriced endpoint sorts last
 * .why = an endpoint with no rate reads as NaN, and NaN breaks the comparator —
 *        it could head the floor. no rate is never "cheapest"
 */
const asSortableCost = (estUsd: number): number =>
  Number.isFinite(estUsd) ? estUsd : Number.POSITIVE_INFINITY;

/**
 * .what = the stream speed that a given share of observed calls meets or beats
 * .why = `speed.p90` asks that 90% of calls stream at ≥ N, so it reads the 10th
 *        percentile from the slow end of our own calls
 */
const asObservedSlowEnd = (input: {
  speedsTps: number[];
  percentile: SupplySpeedTailPercentile;
}): number => {
  const sorted = [...input.speedsTps].sort((a, b) => a - b);
  const share = 1 - Number(input.percentile.slice(1)) / 100;
  const at = Math.min(sorted.length - 1, Math.floor(share * sorted.length));
  return sorted[at] ?? 0;
};

/**
 * .what = one promise, as a check an endpoint keeps or fails, with the fix where it empties the set
 * .why = the same list drives the filter, the funnel, each exclusion reason, and the
 *        refusal's fix line, so a fix can never drift from the step it names
 */
type PromiseCheck = {
  promise: string;
  keep: (endpoint: OpenRouterEndpoint) => boolean;
  fix: string;
};

// the fix where no host survives a filter word of the slug
const FIX_FILTER = 'fix: drop or loosen the promise where the count reaches 0';

// the fix where no host survives a bound on a figure: loosen it in the direction it bounds
const FIX_BOUND_LATENCY =
  'fix: raise the latency bound where the count reaches 0, or drop it';
const FIX_BOUND_FLOOR =
  'fix: lower the bound where the count reaches 0, or drop it';

/**
 * .what = the fix line where no host lists one param the ask needs
 * .why = a schema param is fixed in the ask (a z.string() reply), a reasoning param by
 *        a drop of the effort, any other param by a drop of that param
 */
const asParamFix = (input: { param: string }): string => {
  if (input.param === 'response_format' || input.param === 'structured_outputs')
    return 'fix: no endpoint honors a json schema. ask for a z.string() reply, or choose another model';
  if (input.param === 'reasoning')
    return 'fix: no endpoint supports(reasoning). drop the effort from the ask, or choose a model whose hosts list reasoning';
  return `fix: no endpoint supports(${input.param}). drop that param from the ask, or choose another model`;
};

/**
 * .what = the fix line where a thought budget fills every host's output limit
 * .why = the fix must name the number to go below, never leave the caller to guess it
 *
 * .note = the number comes from the hosts that list every param the ask needs: the thought
 *         step runs after the param steps, so a host that lacks a param could never serve
 */
const asThoughtBudgetFix = (input: {
  endpoints: OpenRouterEndpoint[];
  paramsRequired: string[];
}): string => {
  const limits = input.endpoints
    .filter((endpoint) =>
      input.paramsRequired.every((param) =>
        endpoint.supportedParameters.includes(param),
      ),
    )
    .map((endpoint) => endpoint.maxCompletionTokens)
    .filter((limit): limit is number => limit !== null);
  if (limits.length === 0)
    return "fix: lower effort.budget.tokens below the hosts' output limit, so the answer has room";
  return `fix: lower effort.budget.tokens below ${Math.max(...limits).toLocaleString('en-US')}, the largest output limit a host lists, so the answer has room`;
};

/**
 * .what = the checks implied by the slug's filters and the ask's params
 * .why = each filter word becomes one named check, in a fixed order; each label
 *        names the source of the figure it reads (F16)
 */
const getAllPromiseChecks = (input: {
  endpoints: OpenRouterEndpoint[];
  filters: SupplyFilters;
  paramsRequired: string[];
  tagsJsonIgnored: string[];
  tokensThoughtBudget: number | null;
  hostViews: Record<string, HostView>;
}): PromiseCheck[] => {
  const { filters } = input;
  const asView = (tag: string): HostView =>
    input.hostViews[tag] ?? HOST_VIEW_NONE;
  // .note = one check per param, so the step that empties the funnel names the one param no host lists
  const checks: (PromiseCheck | null)[] = [
    ...input.paramsRequired.map((param) => ({
      promise: `supports(${param})`,
      keep: (e: OpenRouterEndpoint) => e.supportedParameters.includes(param),
      fix: asParamFix({ param }),
    })),
    input.tokensThoughtBudget !== null
      ? {
          // .why = a budget at or past the host's output limit leaves no room to answer (q6)
          promise: `thought<output.max (budget ${input.tokensThoughtBudget.toLocaleString('en-US')} tokens)`,
          keep: (e) =>
            e.maxCompletionTokens === null ||
            (input.tokensThoughtBudget ?? 0) < e.maxCompletionTokens,
          fix: asThoughtBudgetFix({
            endpoints: input.endpoints,
            paramsRequired: input.paramsRequired,
          }),
        }
      : null,
    input.tagsJsonIgnored.length
      ? {
          promise: 'honors(json) — no prose or 0-char reply seen, 7d',
          keep: (e) => !input.tagsJsonIgnored.includes(e.tag),
          fix: 'fix: every json-capable endpoint answered prose or 0 chars on this machine within 7 days. ask for a z.string() reply, or choose another model',
        }
      : null,
    filters.speedMinTps !== null
      ? {
          promise: `speed>=${filters.speedMinTps}tps (reported)`,
          keep: (e) =>
            e.throughputTps !== null &&
            e.throughputTps >= (filters.speedMinTps ?? 0),
          fix: FIX_BOUND_FLOOR,
        }
      : null,
    ...(['p75', 'p90', 'p99'] as const).map((percentile) => {
      const minTps = filters.speedTailMinTps[percentile];
      if (minTps === null) return null;
      return {
        promise: `speed.${percentile}>=${minTps}tps (observed, else reported p50 under ${OBSERVED_CALLS_MIN} calls)`,
        keep: (e: OpenRouterEndpoint) => {
          const view = asView(e.tag);
          if (view.speedsTps.length >= OBSERVED_CALLS_MIN)
            return (
              asObservedSlowEnd({ speedsTps: view.speedsTps, percentile }) >=
              minTps
            );
          return e.throughputTps !== null && e.throughputTps >= minTps;
        },
        fix: FIX_BOUND_FLOOR,
      };
    }),
    ...SUPPLY_PERCENTILES.map((percentile) => {
      const maxSec = filters.latencyMaxSec[percentile];
      if (maxSec === null) return null;
      return {
        promise: `latency.${percentile}<=${maxSec}s (reported)`,
        keep: (e: OpenRouterEndpoint) => {
          const latencyMs = e.latencyMs[percentile];
          return latencyMs !== null && latencyMs <= maxSec * 1000;
        },
        fix: FIX_BOUND_LATENCY,
      };
    }),
    filters.uptimeMinPct !== null
      ? {
          promise: `uptime>=${filters.uptimeMinPct}pct (reported 5m · 30m)`,
          keep: (e) =>
            e.uptimePct.last5m !== null &&
            e.uptimePct.last30m !== null &&
            e.uptimePct.last5m >= (filters.uptimeMinPct ?? 0) &&
            e.uptimePct.last30m >= (filters.uptimeMinPct ?? 0),
          fix: FIX_BOUND_FLOOR,
        }
      : null,
    filters.precision !== null
      ? {
          promise: `precision=${filters.precision}`,
          keep: (e) => e.quantization === filters.precision,
          fix: FIX_FILTER,
        }
      : null,
    filters.privacy === 'full'
      ? {
          promise: 'privacy=full (zdr list)',
          keep: (e) => e.zdr,
          fix: FIX_FILTER,
        }
      : null,
    filters.region === 'usa'
      ? {
          promise: 'region=usa',
          keep: (e) => isUsaTag({ tag: e.tag }),
          fix: FIX_FILTER,
        }
      : null,
    filters.priceMaxUsdPerMillion !== null
      ? {
          promise: `price.max=${filters.priceMaxUsdPerMillion}usd/M`,
          keep: (e) =>
            e.pricePromptUsdPerToken * 1e6 <=
              (filters.priceMaxUsdPerMillion ?? 0) &&
            e.priceCompletionUsdPerToken * 1e6 <=
              (filters.priceMaxUsdPerMillion ?? 0),
          fix: FIX_FILTER,
        }
      : null,
  ];
  return checks.filter((check): check is PromiseCheck => check !== null);
};

/**
 * .what = why a qualified host sits this ask out, if it does
 * .why = the record skip (two bad calls in 15 min, F25) and the slide (a reported
 *        p50 ≥ 10% under its 30-min high, F26) each move a host aside
 */
const asSkipReason = (input: {
  endpoint: OpenRouterEndpoint;
  view: HostView;
  reads: HostFigureRead[];
}): string | null => {
  if (input.view.badWithinWindow >= RECORD_SKIP_BAD_MIN)
    return `skip: record (observed ${input.view.badWithinWindow} bad calls in 15 min)`;
  const slide = getOneHostSlide({
    reads: input.reads,
    throughputTpsNow: input.endpoint.throughputTps,
  });
  if (slide)
    return `skip: slide (reported p50 ${slide.highTps} → ${slide.nowTps}, −${Math.round(slide.dropFraction * 100)}%)`;
  return null;
};

/**
 * .what = the rank's multiplier: one plus the host's observed bad-call share
 * .why = a host that fails us costs a re-sent prompt; the share prices that in,
 *        and its fixed prior lets it fall toward 0 as the record decays (F25)
 */
const asBadShareFactor = (input: { view: HostView }): number =>
  1 +
  input.view.badDecayed /
    (input.view.badDecayed + input.view.goodDecayed + RANK_PRIOR_GOOD);

/**
 * .what = each endpoint graded and ranked: its input estimate, the first promise
 *         it fails, and why it sits this ask out
 * .why = the floor walks this list by expected cost; among equal cost, fastest
 *        first (F3). `failed` is null for an endpoint that keeps every promise
 */
const getAllRankedVerdicts = (input: {
  endpoints: OpenRouterEndpoint[];
  checks: PromiseCheck[];
  tokens: { input: number };
  sort: SupplySort | null;
  hostViews: Record<string, HostView>;
  hostReads: Record<string, HostFigureRead[]>;
}): {
  endpoint: OpenRouterEndpoint;
  estUsd: number;
  expectedUsd: number;
  failed: string | null;
  skipped: string | null;
}[] =>
  input.endpoints
    .map((endpoint) => {
      const view = input.hostViews[endpoint.tag] ?? HOST_VIEW_NONE;
      const estUsd = getOneEndpointCostEstimate({
        endpoint,
        tokens: input.tokens,
      });
      const failed =
        input.checks.find((check) => !check.keep(endpoint))?.promise ?? null;
      return {
        endpoint,
        estUsd,
        expectedUsd: estUsd * asBadShareFactor({ view }),
        failed,
        skipped:
          failed === null
            ? asSkipReason({
                endpoint,
                view,
                reads: input.hostReads[endpoint.tag] ?? [],
              })
            : null,
      };
    })
    .sort(asVerdictComparator({ sort: input.sort }));

/**
 * .what = the order verdicts rank in, per the slug's sort word
 * .why = `sort=throughput` tries the fastest qualified host first; every other
 *        sort, and none, keeps the floor's order: least expected cost first, then
 *        fastest. expected cost is the input estimate priced up by the host's
 *        observed bad-call share (F25)
 *
 * .note = `latency` reaches here only without floor, where openrouter orders the
 *         admitted set itself; the local rank then only shapes the report
 *
 * .note = binary `(a, b)` by necessity: it is the comparator `Array.prototype.sort` calls
 */
const asVerdictComparator =
  (input: { sort: SupplySort | null }) =>
  (
    a: { endpoint: OpenRouterEndpoint; expectedUsd: number },
    b: { endpoint: OpenRouterEndpoint; expectedUsd: number },
  ): number => {
    const byCost =
      asSortableCost(a.expectedUsd) - asSortableCost(b.expectedUsd);
    const bySpeed =
      (b.endpoint.throughputTps ?? 0) - (a.endpoint.throughputTps ?? 0);
    if (input.sort === 'throughput') return bySpeed || byCost;
    return byCost || bySpeed;
  };

/**
 * .what = how many endpoints survive each promise, applied in turn
 * .why = the funnel shows each promise's toll, so a refusal names the step
 *        that emptied the set
 */
const getAllFunnelSteps = (input: {
  endpoints: OpenRouterEndpoint[];
  checks: PromiseCheck[];
}): { promise: string; left: number }[] => {
  // the endpoints that keep every promise up to and with this one
  const getAllKeptThrough = (checkAt: number): OpenRouterEndpoint[] =>
    input.endpoints.filter((endpoint) =>
      input.checks.slice(0, checkAt + 1).every((check) => check.keep(endpoint)),
    );
  return [
    { promise: 'all endpoints', left: input.endpoints.length },
    ...input.checks.map((check, checkAt) => ({
      promise: check.promise,
      left: getAllKeptThrough(checkAt).length,
    })),
  ];
};

/**
 * .what = the fix line for an empty funnel: the fix of the check that emptied it
 * .why = each check carries its own fix, so no label is parsed back into a cause
 */
const getOneEmptyFunnelFix = (input: {
  checks: PromiseCheck[];
  funnel: { left: number }[];
}): string => {
  // funnel row 0 is "all endpoints"; row n+1 is check n
  const rowEmptied = input.funnel.findIndex((f) => f.left === 0);
  return input.checks[rowEmptied - 1]?.fix ?? FIX_FILTER;
};

/**
 * .what = the qualified endpoints, by expected cost for this ask, plus why
 * .why = a filtered ask may only admit endpoints in this set; the funnel and
 *        per-endpoint verdicts let the caller see why each lost or sat out
 *
 * .note = an empty set is refused with the funnel — each promise and how many
 *         endpoints it left — so the caller sees which promise emptied it
 * .note = the record skip and the slide never empty the set: when every
 *         qualified host would sit out, they all return, ranked, and
 *         `skipsLifted` says so
 */
export const getAllQualifiedEndpoints = (input: {
  model: string;
  endpoints: OpenRouterEndpoint[];
  filters: SupplyFilters;
  paramsRequired: string[];
  tagsJsonIgnored: string[]; // hosts this machine saw answer prose where json was owed
  tokens: { input: number };
  tokensThoughtBudget: number | null; // the ask's effort.budget.tokens; null = no budget
  hostViews: Record<string, HostView>; // this process's own calls, by tag
  hostReads: Record<string, HostFigureRead[]>; // this process's reads of reported p50, by tag
}): {
  qualified: OpenRouterEndpoint[];
  funnel: { promise: string; left: number }[];
  verdicts: {
    endpoint: OpenRouterEndpoint;
    estUsd: number;
    expectedUsd: number;
    failed: string | null;
    skipped: string | null;
  }[];
  skipsLifted: boolean;
} => {
  const checks = getAllPromiseChecks(input);

  // grade and rank each endpoint; count how many survive each promise
  const verdicts = getAllRankedVerdicts({
    endpoints: input.endpoints,
    checks,
    tokens: input.tokens,
    sort: input.filters.sort,
    hostViews: input.hostViews,
    hostReads: input.hostReads,
  });
  const funnel = getAllFunnelSteps({ endpoints: input.endpoints, checks });
  const keptByWords = verdicts.filter((v) => v.failed === null);

  // refuse an empty set, with the step that emptied it
  if (keptByWords.length === 0)
    throw getOneNoQualifiedEndpointError({
      model: input.model,
      filters: input.filters,
      funnel,
      verdicts,
      fix: getOneEmptyFunnelFix({ checks, funnel }),
    });

  // the skips move hosts aside, but never empty the set
  const keptBySkips = keptByWords.filter((v) => v.skipped === null);
  const skipsLifted = keptBySkips.length === 0;
  const qualified = (skipsLifted ? keptByWords : keptBySkips).map(
    (v) => v.endpoint,
  );
  return { qualified, funnel, verdicts, skipsLifted };
};
