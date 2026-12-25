import { type IsoTimeStamp, now } from 'iso-time';
import {
  withExtendableCacheAsync,
  withSimpleCacheAsync,
} from 'with-simple-cache';
import { z } from 'zod';

import type { OpenRouterCatalogModel } from '../../domain.objects/OpenRouterCatalogModel';
import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';
import { asCacheEvidence } from './asCacheEvidence';
import { asCacheEvidenceAdded } from './asCacheEvidenceAdded';
import { asOpenRouterCacheKey } from './asOpenRouterCacheKey';
import { asOpenRouterCatalogModels } from './asOpenRouterCatalogModels';
import { asOpenRouterEndpointCacheKey } from './asOpenRouterEndpointCacheKey';
import { asOpenRouterEndpoints } from './asOpenRouterEndpoints';
import { asServedFamilies } from './asServedFamilies';
import { asServedFamiliesAdded } from './asServedFamiliesAdded';
import { CACHE_FLAG_DURATION } from './CACHE_FLAG_DURATION';
import { CACHE_WARM_WINDOW } from './CACHE_WARM_WINDOW';
import { cacheOpenRouterOnDisk } from './cacheOpenRouterOnDisk';
import { getAllZdrTagsByModel } from './getAllZdrTagsByModel';
import { getOneOpenRouterJson } from './getOneOpenRouterJson';
import { isCacheEvidenceFlaggedAt } from './isCacheEvidenceFlaggedAt';
import { setCacheRecordReduced } from './setCacheRecordReduced';

/**
 * .what = the cache read name for a host that ignored a json schema
 * .why = one name, shared by the read and the write, so the two never drift
 */
const JSON_IGNORED_READ = 'json-ignored';

/**
 * .what = the cache read names, and the shapes, of the prompt-cache records
 * .why = one name and one schema each, shared by the read and the write, so the two never drift
 *
 * .note = these are this machine's observations, not openrouter state: many
 *         processes write them, so each read goes to the source, never a memory copy
 * .note = served: per host, each family's head and its first live serve, 5 min
 * .note = cache-evidence: per host, its warm misses and reads (5 min from the
 *         last) and its flag's end (7 days, F4), in one record, so the flag and
 *         the counts it follows commit in one write
 * .note = one record per (model, host), never one per family: the file count is
 *         bounded by hosts, not by prompts
 */
const SERVED_READ = 'served';
const CACHE_EVIDENCE_READ = 'cache-evidence';

/**
 * .what = how many times a record write may lose a race before it fails loud
 * .why = each round of a contended write has one winner, so N concurrent writers
 *        need at most N tries. 64 is far above the widest fan a caller fires at
 *        one host (the vision's measured fans: 8 and 9 lanes); past it the disk
 *        is stuck, not contended
 */
const CACHE_RECORD_TRIES_MAX = 64;

/**
 * .what = the cache read name, and the shape, of a tier's pick
 * .why = one name and one schema, shared by the read and the write
 */
const TIER_PICK_READ = 'tier-pick';

/**
 * .what = the cache read name of a model's endpoints
 * .why = one name, shared by the read and the drop (case=21), so a drop never misses
 *
 * .note = named for its shape, never a bare version: the disk is shared by every
 *         worktree and every release on this machine, and two branches that each
 *         bump to the next integer write two shapes under one key. an entry of a
 *         prior shape — no `maxCompletionTokens`, or no cache-read rate — must
 *         never deserialize as this one
 */
const ENDPOINTS_READ = 'endpoints.with-cache-read';
const SCHEMA_TIER_PICK = z.object({ model: z.string() });

/**
 * .what = the endpoints of one model, memoized 30 min in memory and on disk
 * .why = throughput is openrouter's p50 over the last 30 min, so a fresher read
 *        buys no fresher number; ~46KB per model
 *
 * .note = extendable, so a refused endpoint can drop its model's entry (case=21)
 */
const getAllEndpointsForModel = withExtendableCacheAsync(
  async (input: {
    model: string;
    apiKey: string;
  }): Promise<Omit<OpenRouterEndpoint, 'zdr'>[]> => {
    const body = await getOneOpenRouterJson({
      path: `/models/${input.model}/endpoints`,
      apiKey: input.apiKey,
    });
    return asOpenRouterEndpoints({ body, model: input.model });
  },
  {
    cache: cacheOpenRouterOnDisk,
    expiration: { minutes: 30 },
    serialize: {
      key: (input) =>
        asOpenRouterCacheKey({ read: ENDPOINTS_READ, model: input.model }),
      value: (output) => JSON.stringify(output),
    },
    deserialize: { value: (cached) => JSON.parse(cached) },
  },
);

/**
 * .what = every model openrouter lists, memoized 60 min in memory and on disk
 * .why = an unlisted slug is checked against the catalog before any spend; a
 *        typo is answered with the nearest ids; a withdrawn model is named as
 *        such. id + date alone, so a warm read is a few kilobytes
 */
const getAllModelsFromCatalog = withSimpleCacheAsync(
  async (input: { apiKey: string }): Promise<OpenRouterCatalogModel[]> => {
    const body = await getOneOpenRouterJson({
      path: '/models',
      apiKey: input.apiKey,
    });
    return asOpenRouterCatalogModels({ body });
  },
  {
    cache: cacheOpenRouterOnDisk,
    expiration: { minutes: 60 },
    serialize: {
      // .note = 'catalog.v2', never 'catalog' nor 'models': an entry from a
      //         prior release, with no `createdAt`, must never deserialize as this shape
      key: () => asOpenRouterCacheKey({ read: 'catalog.v2', model: null }),
      value: (output) => JSON.stringify(output),
    },
    deserialize: { value: (cached) => JSON.parse(cached) },
  },
);

/**
 * .what = the openrouter sdk for supply reads
 * .why = one list per model: each endpoint with its price, speed, params, and
 *        zero-retention membership. openrouter serves the last apart from the
 *        rest; two reads, two caches, one list to the caller
 *
 * .note = a failed read is never cached; the next ask reads again
 * .note = a corrupt cache entry reads as a miss (cacheOpenRouterOnDisk)
 */
export const sdkOpenRouterEndpoints = {
  getAllForModel: async (input: {
    model: string;
    apiKey: string;
  }): Promise<OpenRouterEndpoint[]> => {
    const [endpoints, zdrTagsByModel] = await Promise.all([
      getAllEndpointsForModel.execute(input),
      getAllZdrTagsByModel({ apiKey: input.apiKey }),
    ]);
    const zdrTags = zdrTagsByModel[input.model] ?? [];
    return endpoints.map((endpoint) => ({
      ...endpoint,
      zdr: zdrTags.includes(endpoint.tag),
    }));
  },

  /**
   * .what = drops one model's cached endpoints, so the next read is live
   * .why = an endpoint openrouter refuses as absent proves the cached list
   *        stale; a stale list must not outlive its proof by 30 min (case=21)
   *
   * .note = idempotent: a model with no entry is a no-op
   */
  delForModel: (input: { model: string }): Promise<void> =>
    getAllEndpointsForModel.invalidate({
      forKey: asOpenRouterCacheKey({
        read: ENDPOINTS_READ,
        model: input.model,
      }),
    }),

  /**
   * .what = the tags, of those given, whose host ignored a json schema on this model
   * .why = a host that answered prose where json was owed is skipped by every
   *        json ask on this machine, for a week, so no ask pays to learn it twice
   *
   * .note = one key per (model, tag): each read is memory-first, and a tag with
   *         no entry, or an expired one, reads as absent
   */
  getAllJsonIgnoredTags: async (input: {
    model: string;
    tags: string[];
  }): Promise<string[]> => {
    const marks = await Promise.all(
      input.tags.map(async (tag) => ({
        tag,
        value: await cacheOpenRouterOnDisk.get(
          asOpenRouterEndpointCacheKey({
            read: JSON_IGNORED_READ,
            model: input.model,
            tag,
          }),
        ),
      })),
    );
    return marks.filter((mark) => mark.value !== undefined).map((m) => m.tag);
  },

  /**
   * .what = records that a host ignored a json schema on this model, for 7 days
   * .why = the record lives in the machine's shared disk cache, so every
   *        process and every repo on this machine skips that host
   *
   * .note = idempotent: a second record of the same pair restarts its 7 days
   */
  setJsonIgnoredTag: (input: { model: string; tag: string }): Promise<void> =>
    cacheOpenRouterOnDisk.set(
      asOpenRouterEndpointCacheKey({
        read: JSON_IGNORED_READ,
        model: input.model,
        tag: input.tag,
      }),
      JSON.stringify({ jsonIgnored: true }),
      { expiration: { days: 7 } },
    ),

  /**
   * .what = when this machine first served this family's head on this host, within the last 5 min
   * .why = an ask is warm only if its head was served here before the ask was
   *        sent (`isServedWarmAt`); the observer reads the serve, then judges
   *
   * .note = an absent, expired, or wrong-shape record reads as null
   */
  getOneServedAt: async (input: {
    model: string;
    tag: string;
    family: string;
  }): Promise<IsoTimeStamp | null> =>
    asServedFamilies({
      cached: await cacheOpenRouterOnDisk.get(
        asOpenRouterEndpointCacheKey({
          read: SERVED_READ,
          model: input.model,
          tag: input.tag,
        }),
        { consistency: 'source-first' },
      ),
    })[input.family] ?? null,

  /**
   * .what = records that this machine served this family's head on this host at `at`
   * .why = a later ask of the family, sent after `at`, reads as warm
   *
   * .note = idempotent: a second serve inside the window keeps the first stamp, so a
   *         fan sibling sent after it still reads warm (`asServedFamiliesAdded`).
   *         the record holds one host's recent families, pruned to 5 min and capped
   */
  setOneServedAt: async (input: {
    model: string;
    tag: string;
    family: string;
    at: IsoTimeStamp;
  }): Promise<void> => {
    await setCacheRecordReduced(
      {
        key: asOpenRouterEndpointCacheKey({
          read: SERVED_READ,
          model: input.model,
          tag: input.tag,
        }),
        reduce: (prior) =>
          asServedFamiliesAdded({
            prior,
            family: input.family,
            at: input.at,
            window: CACHE_WARM_WINDOW,
          }),
        expiration: CACHE_WARM_WINDOW,
        triesMax: CACHE_RECORD_TRIES_MAX,
      },
      { cache: cacheOpenRouterOnDisk },
    );
  },

  /**
   * .what = adds one warm miss, or one read, to this host's evidence, and returns whether the host is now flagged
   * .why = one compare-and-set write commits the counts and the flag together,
   *        so no interleave of replies, in one process or many, can leave a
   *        flag the counts do not hold (`asCacheEvidenceAdded`)
   *
   * .note = not idempotent by design: each call is one observed reply. the
   *         observer calls it once per reply
   */
  setOneCacheEvidenceAdded: async (input: {
    model: string;
    tag: string;
    outcome: 'miss' | 'read';
    at: IsoTimeStamp;
  }): Promise<{ flagged: boolean }> => {
    const written = await setCacheRecordReduced(
      {
        key: asOpenRouterEndpointCacheKey({
          read: CACHE_EVIDENCE_READ,
          model: input.model,
          tag: input.tag,
        }),
        reduce: (prior) =>
          asCacheEvidenceAdded({
            prior,
            outcome: input.outcome,
            at: input.at,
            window: CACHE_WARM_WINDOW,
            flagFor: CACHE_FLAG_DURATION,
          }),
        expiration: CACHE_FLAG_DURATION, // .note = the record outlives its counts; the reduce owns each window
        triesMax: CACHE_RECORD_TRIES_MAX,
      },
      { cache: cacheOpenRouterOnDisk },
    );
    return {
      flagged: isCacheEvidenceFlaggedAt({
        evidence: asCacheEvidence({ cached: written }),
        at: input.at,
      }),
    };
  },

  /**
   * .what = the tags, of those given, this machine flagged for no cache read on this model
   * .why = a flagged host fails `cache` until its flag ends or it reads, so no
   *        `cache` ask pays to learn it twice; the flag moves no other ask
   *
   * .note = one record per (model, tag); an absent, expired, or wrong-shape
   *         record reads as unflagged
   */
  getAllCacheFlaggedTags: async (input: {
    model: string;
    tags: string[];
  }): Promise<string[]> => {
    const at = now({ precision: 'milli.x10^-3' });
    const marks = await Promise.all(
      input.tags.map(async (tag) => ({
        tag,
        flagged: isCacheEvidenceFlaggedAt({
          evidence: asCacheEvidence({
            cached: await cacheOpenRouterOnDisk.get(
              asOpenRouterEndpointCacheKey({
                read: CACHE_EVIDENCE_READ,
                model: input.model,
                tag,
              }),
              { consistency: 'source-first' },
            ),
          }),
          at,
        }),
      })),
    );
    return marks.filter((mark) => mark.flagged).map((mark) => mark.tag);
  },

  /**
   * .what = the model this machine picked for a tier, if picked within 7 days
   * .why = a tier holds still for a week, so a new release never swaps the
   *        model under a caller mid-task, and the catalog walk runs once a week
   *
   * .note = a tier with no entry, or an expired one, reads as null
   */
  getOneTierPick: async (input: { tier: string }): Promise<string | null> => {
    const cached = await cacheOpenRouterOnDisk.get(
      asOpenRouterCacheKey({ read: TIER_PICK_READ, model: input.tier }),
    );
    if (cached === undefined) return null;
    return SCHEMA_TIER_PICK.parse(JSON.parse(cached)).model;
  },

  /**
   * .what = records the model this machine picked for a tier, for 7 days
   * .why = the record lives in the machine's shared disk cache, so every
   *        process and every repo on this machine reaches the same model
   *
   * .note = idempotent: a second record of the same pick restarts its 7 days
   */
  setOneTierPick: (input: { tier: string; model: string }): Promise<void> =>
    cacheOpenRouterOnDisk.set(
      asOpenRouterCacheKey({ read: TIER_PICK_READ, model: input.tier }),
      JSON.stringify({ model: input.model }),
      { expiration: { days: 7 } },
    ),

  /**
   * .note = the catalog read lives beside the endpoints read: one cache, one
   *         auth path, one failure message
   */
  getAllCatalogModels: (input: {
    apiKey: string;
  }): Promise<OpenRouterCatalogModel[]> => getAllModelsFromCatalog(input),
};

/**
 * .what = the shape of the sdk, for a caller that takes it as context
 * .why = an operation that reads routes declares this dependency, so a test
 *        can pass a fake and the call site shows what it reaches
 */
export type SdkOpenRouterEndpoints = typeof sdkOpenRouterEndpoints;

/**
 * .what = the slice of the sdk the cache-read records use
 * .why = the observer and the orchestrator take it as context; one name, so a
 *        new record method is added in one place
 */
export type SdkCacheRecords = Pick<
  SdkOpenRouterEndpoints,
  'getOneServedAt' | 'setOneServedAt' | 'setOneCacheEvidenceAdded'
>;
