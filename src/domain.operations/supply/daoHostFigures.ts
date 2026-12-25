import type { IsoTimeStamp } from 'iso-time';

import { genWindowedHostStore } from './genWindowedHostStore';

/**
 * .what = one reported p50 throughput this process read for one host
 * .why = the slide (F26) compares the latest read to the host's high over 30 min
 */
export type HostFigureRead = { at: IsoTimeStamp; throughputTps: number };

/**
 * .what = the reads this process holds, kept 30 min
 * .why = the slide lives in memory, per process, like the host record, and reaches
 *        back 30 min
 */
const reads = genWindowedHostStore<HostFigureRead>({ window: { minutes: 30 } });

/**
 * .what = the per-process memory of reported throughput reads, by host
 * .why = openrouter refreshes its figures about every 5 min; the process keeps
 *        its last reads so a dip shows as a slide (F26)
 */
export const daoHostFigures = {
  /**
   * .what = records one read per host that reports a figure
   * .why = each endpoints read adds a point to every measured host's series
   *
   * .note = a host with no reported figure adds no read; a null is never a dip
   */
  setAll: (input: {
    model: string;
    at: IsoTimeStamp;
    reads: { tag: string; throughputTps: number | null }[];
  }): void =>
    input.reads.forEach((read) => {
      if (read.throughputTps === null) return;
      reads.set({
        model: input.model,
        tag: read.tag,
        item: { at: input.at, throughputTps: read.throughputTps },
      });
    }),

  /**
   * .what = the reads of each host given, for one model, inside 30 min as of a moment
   * .why = the preflight checks every candidate's slide at once; aged at read time,
   *        so a gap between asks never hands the slide an expired high
   */
  getAll: (input: {
    model: string;
    tags: string[];
    asOf: IsoTimeStamp;
  }): Record<string, HostFigureRead[]> => reads.getAll(input),

  /**
   * .what = forgets every read
   * .why = a test starts from a clean memory
   */
  del: (): void => reads.del(),
};

/**
 * .what = the shape of the reads memory, for a caller that takes it as context
 * .why = a test passes its own store
 */
export type DaoHostFigures = typeof daoHostFigures;
