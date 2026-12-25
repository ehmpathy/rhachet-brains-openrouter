import type { IsoTimeStamp } from 'iso-time';

import type { HostCallMark } from '../../domain.objects/HostCallMark';
import { genWindowedHostStore } from './genWindowedHostStore';

/**
 * .what = the marks this process holds, kept 2 hours
 * .why = the host record lives in memory, per process (F21, ruled by the wisher);
 *        every read reaches back at most 30 min, so two hours bounds the store
 */
const marks = genWindowedHostStore<HostCallMark>({ window: { hours: 2 } });

/**
 * .what = the per-process host record: each call's mark, by host
 * .why = the walk writes a mark per hop; the preflight reads them per host
 */
export const daoHostRecord = {
  /**
   * .what = records one call's mark
   * .why = each hop's outcome teaches the next ask (F21)
   */
  set: (input: { mark: HostCallMark }): void =>
    marks.set({
      model: input.mark.model,
      tag: input.mark.tag,
      item: input.mark,
    }),

  /**
   * .what = the marks of each host given, for one model, inside the window as of a moment
   * .why = the preflight reads every candidate host at once
   */
  getAll: (input: {
    model: string;
    tags: string[];
    asOf: IsoTimeStamp;
  }): Record<string, HostCallMark[]> => marks.getAll(input),

  /**
   * .what = forgets every mark
   * .why = a test starts from a clean record
   */
  del: (): void => marks.del(),
};

/**
 * .what = the shape of the host record, for a caller that takes it as context
 * .why = a test passes its own store; the call site shows what it reaches
 */
export type DaoHostRecord = typeof daoHostRecord;
