import { getDuration, type IsoTimeStamp, toMilliseconds } from 'iso-time';

/**
 * .what = one reported p50 throughput this process read for one host
 * .why = the slide (F26) compares the latest read to the host's high over 30 min
 */
export type HostFigureRead = { at: IsoTimeStamp; throughputTps: number };

/**
 * .what = how long a read is kept
 * .why = the slide reaches back 30 min
 */
const READS_KEPT = { minutes: 30 } as const;

/**
 * .what = the reads this process holds, per `${model} ${tag}`
 * .why = the slide lives in memory, per process, like the host record
 *
 * .note = deliberate mutation: one module-level map is the store; each write
 *         replaces a key's array whole
 */
const readsByHost = new Map<string, HostFigureRead[]>();

/**
 * .what = the store's key for one host of one model
 * .why = a host's reads on one model say naught of its reads on another
 */
const asHostKey = (input: { model: string; tag: string }): string =>
  `${input.model} ${input.tag}`;

/**
 * .what = the per-process memory of reported throughput reads, by host
 * .why = openrouter refreshes its figures about every 5 min; the process keeps
 *        its last reads so a dip shows as a slide (F26)
 */
export const daoHostFigures = {
  /**
   * .what = records one read per host, and drops reads past 30 min
   * .why = each endpoints read adds a point to every host's series
   */
  setAll: (input: {
    model: string;
    at: IsoTimeStamp;
    reads: { tag: string; throughputTps: number | null }[];
  }): void => {
    const keptMs = toMilliseconds(READS_KEPT);
    input.reads.forEach((read) => {
      if (read.throughputTps === null) return;
      const key = asHostKey({ model: input.model, tag: read.tag });
      const kept = (readsByHost.get(key) ?? []).filter(
        (prior) =>
          toMilliseconds(
            getDuration({
              of: { range: { since: prior.at, until: input.at } },
            }),
          ) < keptMs,
      );
      readsByHost.set(key, [
        ...kept,
        { at: input.at, throughputTps: read.throughputTps },
      ]);
    });
  },

  /**
   * .what = the reads of each host given, for one model
   * .why = the preflight checks every candidate's slide at once
   */
  getAll: (input: {
    model: string;
    tags: string[];
    asOf: IsoTimeStamp; // reads older than 30 min as of this moment are left out
  }): Record<string, HostFigureRead[]> =>
    Object.fromEntries(
      input.tags.map((tag) => [
        tag,
        // .note = aged at read time, as `getOneHostView` ages marks: after a gap between
        //         asks, a read past the window must never set the slide's high
        (readsByHost.get(asHostKey({ model: input.model, tag })) ?? []).filter(
          (read) =>
            toMilliseconds(
              getDuration({
                of: { range: { since: read.at, until: input.asOf } },
              }),
            ) < toMilliseconds(READS_KEPT),
        ), // a new array, so a caller cannot mutate the store
      ]),
    ),

  /**
   * .what = forgets every read
   * .why = a test starts from a clean memory
   */
  del: (): void => {
    readsByHost.clear();
  },
};

/**
 * .what = the shape of the reads memory, for a caller that takes it as context
 * .why = a test passes its own store
 */
export type DaoHostFigures = typeof daoHostFigures;
