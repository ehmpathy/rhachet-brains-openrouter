import { toMilliseconds } from 'iso-time';

import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import type { SupplySort } from '../../domain.objects/SupplySort';
import { asBadCallShare } from './asBadCallShare';
import { asBoundFix } from './asBoundFix';
import {
  SUPPLY_PERCENTILES,
  type SupplyFilters,
  type SupplySpeedTailPercentile,
} from './asSupplyFilters';
import type { HostFigureRead } from './daoHostFigures';
import { getOneBestHostFigure } from './getOneBestHostFigure';
import { getOneHostSlide } from './getOneHostSlide';
import type { getOneHostView } from './getOneHostView';
import { getOneNoQualifiedEndpointError } from './getOneNoQualifiedEndpointError';
import { getOneQualifiedSet } from './getOneQualifiedSet';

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
  // .note = integer math: `1 - 0.9` reads just under 0.1 in floating point, which
  //         would pick one call slower than the word promises
  const sharePct = 100 - Number(input.percentile.slice(1));
  const at = Math.min(
    sorted.length - 1,
    Math.floor((sharePct * sorted.length) / 100),
  );
  return sorted[at] ?? 0;
};

/**
 * .what = one promise, as a check an endpoint keeps or fails, with the fix where it empties the set
 * .why = the same list drives the filter, the funnel, each exclusion reason, and the
 *        refusal's fix line, so a fix can never drift from the step it names
 *
 * .note = `failedAs` names the figure a failed host read, for its verdict; null = the
 *         promise label alone. the funnel step always shows the promise label
 * .note = `fix` reads the endpoints that reached the step, so a fix can name an
 *         upstream cause (a figure no host reports) rather than the caller's bound
 */
type PromiseCheck = {
  promise: string;
  keep: (endpoint: OpenRouterEndpoint) => boolean;
  failedAs: ((endpoint: OpenRouterEndpoint) => string) | null;
  fix: (input: { reached: OpenRouterEndpoint[] }) => string;
};

// the fix where no host survives a filter word of the slug
const FIX_FILTER = 'fix: drop or loosen the promise where the count reaches 0';

/**
 * .what = the fix where a latency bound empties the set
 * .why = when no host that reached the step reports a latency figure at this
 *        percentile, the bound is no fault of the caller's: openrouter stopped the
 *        report, so the refusal names that upstream cause (case=6)
 */
const asLatencyFix = (input: {
  reached: OpenRouterEndpoint[];
  percentile: (typeof SUPPLY_PERCENTILES)[number];
}): string => {
  const isUnreported = input.reached.every(
    (endpoint) => endpoint.latency[input.percentile] === null,
  );
  if (isUnreported)
    return `fix: openrouter reports no latency.${input.percentile} figure for any host of this model; the word cannot be checked. drop the latency word, or retry later`;
  return asBoundFix({
    word: `latency.${input.percentile}`,
    direction: 'max',
    unit: 's',
    best: getOneBestHostFigure({
      reached: input.reached,
      best: 'min',
      read: (e) => {
        const latency = e.latency[input.percentile];
        if (latency === null) return null;
        const sec = toMilliseconds(latency) / 1000;
        return {
          value: sec,
          figure: `reported ${input.percentile} ${sec.toFixed(1)}s`,
        };
      },
    }),
  });
};

/**
 * .what = the speed a `speed.pN` word reads for one host, and the phrase that names its source
 * .why = with 10 or more observed calls, the slow end of our own calls; else the
 *        reported p50 stands in (F24). a failed host's verdict names the figure read (case=19)
 */
const asSpeedTailRead = (input: {
  endpoint: OpenRouterEndpoint;
  view: HostView;
  percentile: SupplySpeedTailPercentile;
}): { tps: number | null; phrase: string } => {
  const calls = input.view.speedsTps.length;
  const callsPhrase = `${calls} call${calls === 1 ? '' : 's'}`;

  // enough observed calls: read the slow end of our own calls
  if (calls >= OBSERVED_CALLS_MIN) {
    const tps = asObservedSlowEnd({
      speedsTps: input.view.speedsTps,
      percentile: input.percentile,
    });
    return {
      tps,
      phrase: `observed ${Math.round(tps * 10) / 10}tps over ${callsPhrase}`,
    };
  }

  // else the reported p50 stands in
  const tps = input.endpoint.throughputTps;
  return {
    tps,
    phrase: `reported p50 ${tps === null ? '—' : `${tps}tps`}, ${callsPhrase}`,
  };
};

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
      failedAs: null,
      fix: () => asParamFix({ param }),
    })),
    input.tokensThoughtBudget !== null
      ? {
          // .why = a budget at or past the host's output limit leaves no room to answer (q6)
          promise: `thought<output.max (budget ${input.tokensThoughtBudget.toLocaleString('en-US')} tokens)`,
          keep: (e) =>
            e.maxCompletionTokens === null ||
            (input.tokensThoughtBudget ?? 0) < e.maxCompletionTokens,
          failedAs: null,
          fix: () =>
            asThoughtBudgetFix({
              endpoints: input.endpoints,
              paramsRequired: input.paramsRequired,
            }),
        }
      : null,
    input.tagsJsonIgnored.length
      ? {
          promise: 'honors(json) — no prose or 0-char reply seen, 7d',
          keep: (e) => !input.tagsJsonIgnored.includes(e.tag),
          failedAs: null,
          fix: () =>
            'fix: every json-capable endpoint answered prose or 0 chars on this machine within 7 days. ask for a z.string() reply, or choose another model',
        }
      : null,
    filters.speedMinTps !== null
      ? {
          promise: `speed>=${filters.speedMinTps}tps (reported)`,
          keep: (e) =>
            e.throughputTps !== null &&
            e.throughputTps >= (filters.speedMinTps ?? 0),
          failedAs: null,
          fix: ({ reached }: { reached: OpenRouterEndpoint[] }) =>
            asBoundFix({
              word: 'speed',
              direction: 'min',
              unit: 'tps',
              best: getOneBestHostFigure({
                reached,
                best: 'max',
                read: (e) =>
                  e.throughputTps === null
                    ? null
                    : {
                        value: e.throughputTps,
                        figure: `reported p50 ${e.throughputTps}tps`,
                      },
              }),
            }),
        }
      : null,
    ...(['p75', 'p90', 'p99'] as const).map((percentile) => {
      const minTps = filters.speedTailMinTps[percentile];
      if (minTps === null) return null;
      const asRead = (e: OpenRouterEndpoint) =>
        asSpeedTailRead({ endpoint: e, view: asView(e.tag), percentile });
      return {
        promise: `speed.${percentile}>=${minTps}tps (observed, else reported p50 under ${OBSERVED_CALLS_MIN} calls)`,
        keep: (e: OpenRouterEndpoint) => {
          const read = asRead(e);
          return read.tps !== null && read.tps >= minTps;
        },
        failedAs: (e: OpenRouterEndpoint) =>
          `speed.${percentile}>=${minTps}tps (${asRead(e).phrase})`,
        fix: ({ reached }: { reached: OpenRouterEndpoint[] }) =>
          asBoundFix({
            word: `speed.${percentile}`,
            direction: 'min',
            unit: 'tps',
            best: getOneBestHostFigure({
              reached,
              best: 'max',
              read: (e) => {
                const read = asRead(e);
                return read.tps === null
                  ? null
                  : { value: read.tps, figure: read.phrase };
              },
            }),
          }),
      };
    }),
    ...SUPPLY_PERCENTILES.map((percentile) => {
      const maxSec = filters.latencyMaxSec[percentile];
      if (maxSec === null) return null;
      return {
        promise: `latency.${percentile}<=${maxSec}s (reported)`,
        keep: (e: OpenRouterEndpoint) => {
          const latency = e.latency[percentile];
          return latency !== null && toMilliseconds(latency) <= maxSec * 1000;
        },
        failedAs: null,
        fix: ({ reached }: { reached: OpenRouterEndpoint[] }) =>
          asLatencyFix({ reached, percentile }),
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
          failedAs: null,
          fix: ({ reached }: { reached: OpenRouterEndpoint[] }) =>
            asBoundFix({
              word: 'uptime',
              direction: 'min',
              unit: 'pct',
              best: getOneBestHostFigure({
                reached,
                best: 'max',
                read: (e) =>
                  e.uptimePct.last5m === null || e.uptimePct.last30m === null
                    ? null
                    : {
                        value: Math.min(
                          e.uptimePct.last5m,
                          e.uptimePct.last30m,
                        ),
                        figure: `reported 5m · 30m low ${Math.min(e.uptimePct.last5m, e.uptimePct.last30m)}%`,
                      },
              }),
            }),
        }
      : null,
    filters.precision !== null
      ? {
          promise: `precision=${filters.precision}`,
          keep: (e) => e.quantization === filters.precision,
          failedAs: null,
          fix: () => FIX_FILTER,
        }
      : null,
    filters.privacy === 'full'
      ? {
          promise: 'privacy=full (zdr list)',
          keep: (e) => e.zdr,
          failedAs: null,
          fix: () => FIX_FILTER,
        }
      : null,
    filters.region === 'usa'
      ? {
          promise: 'region=usa',
          keep: (e) => isUsaTag({ tag: e.tag }),
          failedAs: null,
          fix: () => FIX_FILTER,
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
          failedAs: null,
          fix: () => FIX_FILTER,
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
 * .what = the first promise an endpoint fails, as its verdict shows it; null if it keeps all
 * .why = a check that reads a figure names it for the failed host (`failedAs`); else
 *        the promise label stands
 */
const asFailedVerdict = (input: {
  endpoint: OpenRouterEndpoint;
  checks: PromiseCheck[];
}): string | null => {
  const checkFailed = input.checks.find((check) => !check.keep(input.endpoint));
  if (!checkFailed) return null;
  return checkFailed.failedAs?.(input.endpoint) ?? checkFailed.promise;
};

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
      const failed = asFailedVerdict({ endpoint, checks: input.checks });
      return {
        endpoint,
        estUsd,
        expectedUsd: estUsd * (1 + asBadCallShare({ view })), // a host that fails us costs a re-sent prompt (F25)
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
 * .why = each check carries its own fix, so no label is parsed back into a cause;
 *        the fix reads the endpoints that reached the step
 */
const getOneEmptyFunnelFix = (input: {
  endpoints: OpenRouterEndpoint[];
  checks: PromiseCheck[];
  funnel: { left: number }[];
}): string => {
  // funnel row 0 is "all endpoints"; row n+1 is check n
  const rowEmptied = input.funnel.findIndex((f) => f.left === 0);
  const checkAt = rowEmptied - 1;
  const checkEmptied = input.checks[checkAt];
  if (!checkEmptied) return FIX_FILTER;

  // the endpoints that kept every promise before the one that emptied the set
  const reached = input.endpoints.filter((endpoint) =>
    input.checks.slice(0, checkAt).every((check) => check.keep(endpoint)),
  );
  return checkEmptied.fix({ reached });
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

  // keep the hosts that keep every promise; the skips move hosts aside, but never empty the set
  const { qualified, skipsLifted } = getOneQualifiedSet({ verdicts });

  // refuse an empty set, with the step that emptied it
  if (qualified.length === 0)
    throw getOneNoQualifiedEndpointError({
      model: input.model,
      filters: input.filters,
      funnel,
      verdicts,
      fix: getOneEmptyFunnelFix({
        endpoints: input.endpoints,
        checks,
        funnel,
      }),
    });
  return { qualified, funnel, verdicts, skipsLifted };
};
