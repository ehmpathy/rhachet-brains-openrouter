import {
  getDuration,
  type IsoDuration,
  type IsoTimeStamp,
  toMilliseconds,
} from 'iso-time';

import { asHostKey } from './asHostKey';

/**
 * .what = whether a stamp sits inside a window, as of a moment
 * .why = the write trim and the read filter judge age one way
 */
const isWithinWindow = (input: {
  at: IsoTimeStamp;
  asOf: IsoTimeStamp;
  window: IsoDuration;
}): boolean =>
  toMilliseconds(
    getDuration({ of: { range: { since: input.at, until: input.asOf } } }),
  ) < toMilliseconds(input.window);

/**
 * .what = a per-process store of stamped items, per host of a model, kept for a window
 * .why = the host record and the reads memory hold the same shape: a series per
 *        `${model} ${tag}`, trimmed at write, aged again at read, copied out (F21, F26)
 *
 * .note = deliberate mutation: one map per store, held in this closure; each write
 *         replaces a key's array whole, never mutates it in place
 * .note = a read ages each item as of the moment it is asked for, so a gap between
 *         asks never hands back an item past its window
 */
export const genWindowedHostStore = <T extends { at: IsoTimeStamp }>(input: {
  window: IsoDuration;
}) => {
  const byHost = new Map<string, T[]>();
  return {
    /**
     * .what = appends one item to a host's series, and drops items past the window
     * .why = each write keeps the series bounded
     */
    set: (write: { model: string; tag: string; item: T }): void => {
      const key = asHostKey(write);
      const kept = (byHost.get(key) ?? []).filter((prior) =>
        isWithinWindow({
          at: prior.at,
          asOf: write.item.at,
          window: input.window,
        }),
      );
      byHost.set(key, [...kept, write.item]);
    },

    /**
     * .what = each host's items inside the window as of a moment, for one model
     * .why = a reader sees only what the window still holds; the arrays are new,
     *        so a caller cannot mutate the store
     */
    getAll: (read: {
      model: string;
      tags: string[];
      asOf: IsoTimeStamp;
    }): Record<string, T[]> =>
      Object.fromEntries(
        read.tags.map((tag) => [
          tag,
          (byHost.get(asHostKey({ model: read.model, tag })) ?? []).filter(
            (item) =>
              isWithinWindow({
                at: item.at,
                asOf: read.asOf,
                window: input.window,
              }),
          ),
        ]),
      ),

    /**
     * .what = forgets every item
     * .why = a test starts from a clean store
     */
    del: (): void => {
      byHost.clear();
    },
  };
};
