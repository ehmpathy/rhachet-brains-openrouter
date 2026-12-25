import { type IsoTimeStamp, isIsoTimeStamp } from 'iso-time';
import { z } from 'zod';

/**
 * .what = the shape a host's served record holds: each family's head, and when this machine first served it here within the window
 * .why = one schema, shared by the read and the reduce
 */
const SCHEMA_SERVED_FAMILIES = z.object({
  families: z.record(
    z.string(),
    z.custom<IsoTimeStamp>(
      (stamp) => typeof stamp === 'string' && isIsoTimeStamp(stamp),
    ),
  ),
});

/**
 * .what = the families a host's served record holds, each with its last serve; an absent, unreadable, or wrong-shape entry holds none
 * .why = a corrupt record never reads as warm. the store already reads non-json
 *        as absent (`asCachedJsonOrMiss`); this reads a json entry of a wrong
 *        shape as empty
 */
export const asServedFamilies = (input: {
  cached: string | undefined;
}): Record<string, IsoTimeStamp> => {
  if (input.cached === undefined) return {};
  const parsed = SCHEMA_SERVED_FAMILIES.safeParse(JSON.parse(input.cached));
  return parsed.success ? parsed.data.families : {};
};
