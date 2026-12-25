import { type IsoTimeStamp, now } from 'iso-time';

import { CACHE_WARM_WINDOW } from './CACHE_WARM_WINDOW';
import { isCacheMissCountable } from './isCacheMissCountable';
import { isServedWarmAt } from './isServedWarmAt';
import type { SdkCacheRecords } from './sdkOpenRouterEndpoints';

/**
 * .what = records what one served reply read: warms its head, and adds a read or a warm miss to the host's evidence
 * .why = the records are what `cache` learns from (case=5)
 *
 * .note = warm is judged against `sentAt`, the moment the ask left: a serve
 *         that landed while it was in flight cannot have cached its prefix
 * .note = the counts and the flag commit in one write (`setOneCacheEvidenceAdded`),
 *         so a read clears the flag and two warm misses set it, in any interleave
 * .note = returns whether the ask was warm, and the tag it left flagged, else null
 */
export const setCacheReadRecorded = async (
  input: {
    model: string;
    tag: string;
    family: string;
    tokens: { prompt: number; cached: number };
    sentAt: IsoTimeStamp;
  },
  context: { sdkOpenRouterEndpoints: SdkCacheRecords },
): Promise<{ warm: boolean; flagged: string | null }> => {
  // was the head served here before this ask was sent; then mark this serve
  const at = now({ precision: 'milli.x10^-3' });
  const servedAt = await context.sdkOpenRouterEndpoints.getOneServedAt({
    model: input.model,
    tag: input.tag,
    family: input.family,
  });
  const warm = isServedWarmAt({
    servedAt,
    sentAt: input.sentAt,
    window: CACHE_WARM_WINDOW,
  });
  await context.sdkOpenRouterEndpoints.setOneServedAt({
    model: input.model,
    tag: input.tag,
    family: input.family,
    at,
  });

  // a read is evidence the host caches; a cold or short miss is no evidence
  const isRead = input.tokens.cached > 0;
  if (!isRead && !isCacheMissCountable({ warm, tokens: input.tokens }))
    return { warm, flagged: null };

  // add the read or the warm miss; the host's flag follows in the same write
  const { flagged } =
    await context.sdkOpenRouterEndpoints.setOneCacheEvidenceAdded({
      model: input.model,
      tag: input.tag,
      outcome: isRead ? 'read' : 'miss',
      at,
    });
  return { warm, flagged: flagged ? input.tag : null };
};
