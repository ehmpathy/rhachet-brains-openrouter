import { now } from 'iso-time';
import type OpenAI from 'openai';

import type { OpenRouterReasoning } from '../../domain.objects/OpenRouterReasoning';
import type { SupplyReport } from '../../domain.objects/SupplyReport';
import { asBadCallShare } from './asBadCallShare';
import { asHostCallMark } from './asHostCallMark';
import { asHostFigureReads } from './asHostFigureReads';
import { asRankedReport } from './asRankedReport';
import { asSkippedHosts } from './asSkippedHosts';
import { asSpeedFloorTps } from './asSpeedFloorTps';
import { asStreamClocks } from './asStreamClocks';
import { asSupplyFactsFromReply } from './asSupplyFactsFromReply';
import type { SupplyFilters } from './asSupplyFilters';
import { asSupplyLogLines } from './asSupplyLogLines';
import { asSupplyTime } from './asSupplyTime';
import { asThoughtLevel } from './asThoughtLevel';
import { asTokensThoughtBudget } from './asTokensThoughtBudget';
import type { DaoHostFigures } from './daoHostFigures';
import type { DaoHostRecord } from './daoHostRecord';
import { getAllHostViews } from './getAllHostViews';
import { getAllQualifiedEndpoints } from './getAllQualifiedEndpoints';
import { getOneAdmittedSetCompletion } from './getOneAdmittedSetCompletion';
import { getOneFloorCompletion } from './getOneFloorCompletion';
import { getOneHostView } from './getOneHostView';
import { getOneReplyDefectError } from './getOneReplyDefectError';
import { getOneServedEndpoint } from './getOneServedEndpoint';
import { getOneTokensEstimate } from './getOneTokensEstimate';
import { HOP_STALL_BOUND } from './HOP_STALL_BOUND';
import type { SdkOpenRouterEndpoints } from './sdkOpenRouterEndpoints';
import { setSupplyLogLines } from './setSupplyLogLines';

type ChatRequest = OpenAI.ChatCompletionCreateParamsNonStreaming; // .note = the openai sdk's own type name

/**
 * .what = sends one chat completion, supplied per the slug's filters
 * .why = every ask admits only endpoints that keep every promise, and checked
 *        after. a bare slug carries the default supply filters (asAtomTarget),
 *        so openrouter's balancer never picks the host
 *
 * .note = a reply unfit to read (failed mid-reply, cut off, empty where json is
 *         owed) is refused FIRST. such a reply can carry no `provider`, and the
 *         admit check would misread that as a breach
 * .note = the thought cap enters once, as `reasoning`; each of its uses derives here, so
 *         none can be sent without the others. it rides the request, it requires a host
 *         that lists `reasoning` (a host that does not could think to the limit, the harm
 *         the cap exists to stop, case=6), and it shapes the funnel and the all-thought fix
 * .note = the host record and the reads memory are this process's own (F21, F26)
 */
export const getOneSuppliedCompletion = async (
  input: {
    apiKey: string;
    model: string;
    request: ChatRequest;
    filters: SupplyFilters;
    paramsRequired: string[];
    expectsJson: boolean;
    reasoning: OpenRouterReasoning | null; // the ask's thought cap; null = none set
  },
  context: {
    openai: OpenAI;
    sdkOpenRouterEndpoints: Pick<
      SdkOpenRouterEndpoints,
      | 'getAllForModel'
      | 'delForModel'
      | 'getAllJsonIgnoredTags'
      | 'setJsonIgnoredTag'
    >;
    daoHostRecord: Pick<DaoHostRecord, 'set' | 'getAll'>;
    daoHostFigures: Pick<DaoHostFigures, 'setAll' | 'getAll'>;
    getOneLinkVerdict: () => Promise<'host' | 'openrouter' | 'caller-network'>;
    log: { warn: (line: string) => void };
  },
): Promise<{
  response: OpenAI.ChatCompletion;
  supply: SupplyReport;
  costUsd: number | null; // openrouter's charge; feeds `metrics.cost.cash.total`
}> => {
  // derive each use of the thought cap from the one value
  const request: ChatRequest = {
    ...input.request,
    ...(input.reasoning ? { reasoning: input.reasoning } : {}), // .note = openrouter's field, absent from the sdk's type
  };
  const paramsRequired = input.reasoning
    ? [...input.paramsRequired, 'reasoning']
    : input.paramsRequired;
  const tokensThoughtBudget = asTokensThoughtBudget({
    reasoning: input.reasoning,
  });
  const thoughtLevel = asThoughtLevel({ reasoning: input.reasoning });

  // read the model's endpoints, each marked with its zdr membership
  const endpoints = await context.sdkOpenRouterEndpoints.getAllForModel({
    model: input.model,
    apiKey: input.apiKey,
  });
  const tags = endpoints.map((endpoint) => endpoint.tag);

  // a json ask skips each host this machine saw answer prose in the last 7 days
  const tagsJsonIgnored = input.expectsJson
    ? await context.sdkOpenRouterEndpoints.getAllJsonIgnoredTags({
        model: input.model,
        tags,
      })
    : [];

  // read what this process's own calls and prior reads say of each host, then add this read
  const asOf = now({ precision: 'milli.x10^-3' });
  const marksByTag = context.daoHostRecord.getAll({
    model: input.model,
    tags,
    asOf,
  });
  const hostViews = getAllHostViews({ tags, marksByTag, asOf });
  const hostReads = context.daoHostFigures.getAll({
    model: input.model,
    tags,
    asOf,
  });
  context.daoHostFigures.setAll({
    model: input.model,
    at: asOf,
    reads: asHostFigureReads({ endpoints }),
  });

  // rank every endpoint by expected cost, and keep only the qualified
  const tokensEstimate = getOneTokensEstimate({ request });
  const { qualified, funnel, verdicts, skipsLifted } = getAllQualifiedEndpoints(
    {
      model: input.model,
      endpoints,
      filters: input.filters,
      paramsRequired,
      tagsJsonIgnored,
      tokens: tokensEstimate,
      tokensThoughtBudget,
      hostViews,
      hostReads,
    },
  );

  // floor: walk in rank, one endpoint admitted per hop, each held to the clocks;
  // else admit the whole qualified set at once
  const clocks = asStreamClocks({
    filters: input.filters,
    tokensInput: tokensEstimate.input,
    maxTokens: request.max_tokens ?? null,
  });
  const { response, admitted, attempts, observed } = input.filters.floor
    ? await getOneFloorCompletion(
        {
          model: input.model,
          request,
          filters: input.filters,
          expectsJson: input.expectsJson,
          clocks,
          queue: qualified,
          qualified,
          attempts: [],
          retryAfter: null,
          faultLast: null,
          bound: HOP_STALL_BOUND,
        },
        context,
      )
    : await getOneAdmittedSetCompletion(
        {
          model: input.model,
          request,
          filters: input.filters,
          expectsJson: input.expectsJson,
          clocks,
          qualified,
          attempts: [],
          retryAfter: null,
          faultLast: null,
          bound: HOP_STALL_BOUND,
        },
        context,
      );

  // refuse a reply unfit to read, before the admit check can misread it
  const facts = asSupplyFactsFromReply({ response });
  const replyDefect = getOneReplyDefectError({
    response,
    supply: facts,
    expectsJson: input.expectsJson,
    tokensThoughtBudget,
    thoughtLevel,
  });
  if (replyDefect) throw replyDefect;

  // check the served provider against the admitted set, before the caller reads it
  const served = getOneServedEndpoint({
    provider: facts.provider,
    admitted,
    generationId: facts.generationId,
  });

  // a serve of the whole admitted set streamed naught to observe: mark its host
  // good here; the floor walk marks its own serve
  const markServed =
    observed === null
      ? asHostCallMark({
          attempt: { tag: served.tag, outcome: 'served', observed: null },
          model: input.model,
          at: now({ precision: 'milli.x10^-3' }),
          speedFloorTps: asSpeedFloorTps({ filters: input.filters }),
        })
      : null;
  if (markServed) context.daoHostRecord.set({ mark: markServed });

  // the ask's time and cause, and a line for each cancel, skip, and slow ask
  const attemptsAll = [
    ...attempts,
    { tag: served.tag, outcome: 'served' as const, observed },
  ];
  const time = asSupplyTime({
    served,
    attempts: attemptsAll,
    tokens: {
      input: response.usage?.prompt_tokens ?? null,
      output: response.usage?.completion_tokens ?? null,
      reason:
        response.usage?.completion_tokens_details?.reasoning_tokens ?? null,
    },
    speedFloorTps: asSpeedFloorTps({ filters: input.filters }),
    badCallShareAtPick: asBadCallShare({
      view: hostViews[served.tag] ?? getOneHostView({ marks: [], asOf }),
    }),
  });
  const lines = asSupplyLogLines({
    attempts: attemptsAll,
    endpoints,
    skipped: asSkippedHosts({ verdicts }),
    skipsLifted,
    time,
  });
  setSupplyLogLines({ lines }, context);

  // report the choice: each promise's toll, and why each cheaper endpoint lost
  return {
    response,
    // .note = named fields, never a spread: the report holds exactly `SupplyReport`
    costUsd: facts.costUsd,
    supply: {
      provider: facts.provider,
      generationId: facts.generationId,
      // each endpoint tried, in order; the last one served, in both supply modes
      attempts: attemptsAll,
      choice: {
        tokensEstimate,
        sort: input.filters.sort,
        funnel,
        ranked: asRankedReport({
          verdicts,
          servedTag: served.tag,
          skipsLifted,
        }),
      },
      time,
    },
  };
};
