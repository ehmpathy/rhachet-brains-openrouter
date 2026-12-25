import { type IsoTimeStamp, now } from 'iso-time';

import { isCacheMissCountable } from './isCacheMissCountable';
import { isCacheReadCountsFlagged } from './isCacheReadCountsFlagged';
import { isServedWarmAt } from './isServedWarmAt';
import type { SdkCacheRecords } from './sdkOpenRouterEndpoints';

/**
 * .what = the window in which a serve keeps its head warm
 * .why = past it, a miss may be an eviction, never proof the host cannot cache
 */
const SERVED_WARM_WINDOW = { minutes: 5 };

/**
 * .what = records what one served reply read: warms its head, counts a read or a warm miss, and sets the host's flag to match
 * .why = the records are what `cache` learns from (case=5)
 *
 * .note = warm is judged against `sentAt`, the moment the ask left: a serve
 *         that landed while it was in flight cannot have cached its prefix
 * .note = a read clears the flag, so the flag follows the latest evidence
 * .note = returns whether the ask was warm, and the tag it flagged, else null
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
  const servedAt = await context.sdkOpenRouterEndpoints.getOneServedAt({
    model: input.model,
    tag: input.tag,
    family: input.family,
  });
  const warm = isServedWarmAt({
    servedAt,
    sentAt: input.sentAt,
    window: SERVED_WARM_WINDOW,
  });
  await context.sdkOpenRouterEndpoints.setOneServedAt({
    model: input.model,
    tag: input.tag,
    family: input.family,
    at: now({ precision: 'milli.x10^-3' }),
  });

  // a read is proof the host caches: count it, and clear any flag
  if (input.tokens.cached > 0) {
    await context.sdkOpenRouterEndpoints.setOneCacheReadCountAdded({
      model: input.model,
      tag: input.tag,
      outcome: 'read',
    });
    await context.sdkOpenRouterEndpoints.delCacheFlaggedTag({
      model: input.model,
      tag: input.tag,
    });
    return { warm, flagged: null };
  }

  // a cold or short miss is no evidence: leave the counts
  if (!isCacheMissCountable({ warm, tokens: input.tokens }))
    return { warm, flagged: null };

  // a warm miss adds one; flag on two, with no read beside them
  const counts = await context.sdkOpenRouterEndpoints.setOneCacheReadCountAdded(
    { model: input.model, tag: input.tag, outcome: 'miss' },
  );
  if (!isCacheReadCountsFlagged({ counts })) return { warm, flagged: null };
  await context.sdkOpenRouterEndpoints.setCacheFlaggedTag({
    model: input.model,
    tag: input.tag,
  });
  return { warm, flagged: input.tag };
};
