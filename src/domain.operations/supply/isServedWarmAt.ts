import { type IsoDuration, type IsoTimeStamp, subDuration } from 'iso-time';

import { isIsoTimeStampBefore } from './isIsoTimeStampBefore';

/**
 * .what = was this ask sent to a host that already held its head
 * .why = warm means the head was served here before this ask was sent, within
 *        the window. a serve that lands while the ask is in flight cannot have
 *        cached its prefix, so a cold burst never reads as warm (case=8)
 */
export const isServedWarmAt = (input: {
  servedAt: IsoTimeStamp | null;
  sentAt: IsoTimeStamp;
  window: IsoDuration;
}): boolean => {
  if (input.servedAt === null) return false;
  const since = subDuration(input.sentAt, input.window);
  return (
    isIsoTimeStampBefore({ stamp: input.servedAt, than: input.sentAt }) &&
    !isIsoTimeStampBefore({ stamp: input.servedAt, than: since })
  );
};
