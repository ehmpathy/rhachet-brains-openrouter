import type { IsoTimeStamp } from 'iso-time';

import type { HostCallMark } from '../../domain.objects/HostCallMark';
import { getOneHostView } from './getOneHostView';

/**
 * .what = what this process's own calls say of each host, by tag
 * .why = the speed tail words, the record skip, and the rank each read a host's view;
 *        a host this process never called reads an empty view
 */
export const getAllHostViews = (input: {
  tags: string[];
  marksByTag: Record<string, HostCallMark[]>;
  asOf: IsoTimeStamp;
}): Record<string, ReturnType<typeof getOneHostView>> =>
  Object.fromEntries(
    input.tags.map((tag) => [
      tag,
      getOneHostView({ marks: input.marksByTag[tag] ?? [], asOf: input.asOf }),
    ]),
  );
