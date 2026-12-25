import { asIsoTimeStamp, type IsoTimeStamp } from 'iso-time';

/**
 * .what = is one stamp strictly before another
 * .why = the warm test and the served-record prune each compare two stamps
 *
 * .note = both are cast to one form — utc, millisecond precision, one fixed
 *         width — so their text order is their time order, whatever form each
 *         arrived in (a stamp from `subDuration` may drop its milliseconds)
 */
export const isIsoTimeStampBefore = (input: {
  stamp: IsoTimeStamp;
  than: IsoTimeStamp;
}): boolean =>
  asIsoTimeStamp(input.stamp, { precision: 'milli.x10^-3' }) <
  asIsoTimeStamp(input.than, { precision: 'milli.x10^-3' });
