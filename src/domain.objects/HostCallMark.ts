import type { IsoTimeStamp } from 'iso-time';

/**
 * .what = one call this process made to one host, and how it went
 * .why = the host record (F21) is built from these marks: the record skip, the
 *        rank's bad-call share, and the `speed.pN` words all read them
 *
 * .note = bad = a quality cancel, a served call under the slug's speed floor, a
 *         served call with a gap over 3s, or a throttle (F25)
 * .note = `speedTps` is the observed stream speed of a served call; null for a
 *         call that never served
 */
export type HostCallMark = {
  model: string;
  tag: string;
  at: IsoTimeStamp;
  bad: boolean;
  speedTps: number | null;
};
