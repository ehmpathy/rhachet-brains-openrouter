import type { IsoTimeStamp } from 'iso-time';
import type OpenAI from 'openai';

import type { SupplyCacheReport } from '../../domain.objects/SupplyCacheReport';
import { asSupplyCacheHit } from './asSupplyCacheHit';
import { asSupplyCacheTokens } from './asSupplyCacheTokens';
import { isCacheRecordFault } from './isCacheRecordFault';
import type { SdkCacheRecords } from './sdkOpenRouterEndpoints';
import { setCacheReadRecorded } from './setCacheReadRecorded';

/**
 * .what = reports what a served reply read from the host's cache, and records it for `cache`
 * .why = each reply says what it read (case=6); a warm miss counts toward the
 *        flag (case=5); the serve warms the head for the next ask of the family
 *
 * .note = the reply is already served and billed, so a fault of this machine's
 *         disk never costs the caller the reply: the report says
 *         `recorded: false` instead. only the named disk faults are caught
 *         (`isCacheRecordFault`); all else rethrows
 */
export const setOneCacheReadObserved = async (
  input: {
    model: string;
    tag: string;
    family: string;
    response: OpenAI.ChatCompletion;
    sentAt: IsoTimeStamp; // the moment the ask left, so a serve in flight never counts as warm
  },
  context: { sdkOpenRouterEndpoints: SdkCacheRecords },
): Promise<SupplyCacheReport> => {
  // read the counts the reply billed
  const tokens = asSupplyCacheTokens({ response: input.response });

  // record the read; a disk fault leaves the reply served and says so
  const record = await setCacheReadRecorded(
    {
      model: input.model,
      tag: input.tag,
      family: input.family,
      tokens,
      sentAt: input.sentAt,
    },
    context,
  ).catch((error) => {
    if (!isCacheRecordFault({ error })) throw error;
    return null; // .note = the reply stands; `recorded: false` names the fault
  });

  return {
    family: input.family,
    tokens,
    hit: asSupplyCacheHit({ tokens }),
    warm: record?.warm ?? false,
    flagged: record?.flagged ?? null,
    recorded: record !== null,
  };
};
