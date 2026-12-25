import type { HostCallMark } from '../../domain.objects/HostCallMark';

/**
 * .what = the per-process context a supplied ask reads and writes, faked fresh
 * .why = the host record and the reads memory are module-wide in prod; a test
 *        that shares them would carry one case's marks into the next
 *
 * .note = the link check answers 'host': a healthy link, unless a case says else
 * .note = deliberate mutation: each fake holds its own marks, local to one case
 */
export const genSupplyRecordFake = (input?: {
  layer?: 'host' | 'openrouter' | 'caller-network';
}) => {
  const marks: HostCallMark[] = [];
  const lines: string[] = [];
  return {
    marks,
    lines,
    daoHostRecord: {
      set: (write: { mark: HostCallMark }): void => {
        marks.push(write.mark);
      },
      getAll: (read: {
        model: string;
        tags: string[];
      }): Record<string, HostCallMark[]> =>
        Object.fromEntries(
          read.tags.map((tag) => [
            tag,
            marks.filter((mark) => mark.model === read.model && mark.tag === tag),
          ]),
        ),
    },
    daoHostFigures: {
      setAll: (): void => undefined,
      getAll: (read: { tags: string[] }) =>
        Object.fromEntries(read.tags.map((tag) => [tag, []])),
    },
    getOneLinkVerdict: async () => input?.layer ?? ('host' as const),
    log: {
      warn: (line: string): void => {
        lines.push(line);
      },
    },
  };
};
