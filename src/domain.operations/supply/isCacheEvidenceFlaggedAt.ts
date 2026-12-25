import type { IsoTimeStamp } from 'iso-time';

import type { CacheEvidence } from './asCacheEvidence';
import { isIsoTimeStampBefore } from './isIsoTimeStampBefore';

/**
 * .what = is the host flagged at this moment
 * .why = the flag holds until its end; past it, the host is unflagged with no write
 */
export const isCacheEvidenceFlaggedAt = (input: {
  evidence: CacheEvidence;
  at: IsoTimeStamp;
}): boolean =>
  input.evidence.flaggedUntil !== null &&
  isIsoTimeStampBefore({ stamp: input.at, than: input.evidence.flaggedUntil });
