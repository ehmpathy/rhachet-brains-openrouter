import { getDuration, toMilliseconds } from 'iso-time';

import type { HostCallMark } from '../../domain.objects/HostCallMark';

/**
 * .what = how long a mark is kept
 * .why = every read reaches back at most 30 min; two hours bounds the store
 */
const MARKS_KEPT = { hours: 2 } as const;

/**
 * .what = the marks this process holds, per `${model} ${tag}`
 * .why = the host record lives in memory, per process (F21, ruled by the wisher)
 *
 * .note = deliberate mutation: one module-level map is the store; each write
 *         replaces a key's array whole, never mutates it in place
 */
const marksByHost = new Map<string, HostCallMark[]>();

/**
 * .what = the store's key for one host of one model
 * .why = a host's record on one model says naught of its record on another
 */
const asHostKey = (input: { model: string; tag: string }): string =>
  `${input.model} ${input.tag}`;

/**
 * .what = the per-process host record: each call's mark, by host
 * .why = the walk writes a mark per hop; the preflight reads them per host
 */
export const daoHostRecord = {
  /**
   * .what = records one call's mark, and drops marks past the keep window
   * .why = each hop's outcome teaches the next ask (F21)
   */
  set: (input: { mark: HostCallMark }): void => {
    const key = asHostKey(input.mark);
    const keptMs = toMilliseconds(MARKS_KEPT);
    const kept = (marksByHost.get(key) ?? []).filter(
      (mark) =>
        toMilliseconds(
          getDuration({
            of: { range: { since: mark.at, until: input.mark.at } },
          }),
        ) < keptMs,
    );
    marksByHost.set(key, [...kept, input.mark]);
  },

  /**
   * .what = the marks of each host given, for one model
   * .why = the preflight reads every candidate host at once
   */
  getAll: (input: {
    model: string;
    tags: string[];
  }): Record<string, HostCallMark[]> =>
    Object.fromEntries(
      input.tags.map((tag) => [
        tag,
        [...(marksByHost.get(asHostKey({ model: input.model, tag })) ?? [])], // a copy, so a caller cannot mutate the store
      ]),
    ),

  /**
   * .what = forgets every mark
   * .why = a test starts from a clean record
   */
  del: (): void => {
    marksByHost.clear();
  },
};

/**
 * .what = the shape of the host record, for a caller that takes it as context
 * .why = a test passes its own store; the call site shows what it reaches
 */
export type DaoHostRecord = typeof daoHostRecord;
