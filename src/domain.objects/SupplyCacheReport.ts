/**
 * .what = what one reply read from the host's prompt cache — the record a caller reads as `output.supply.cache`
 * .why = a caller measures its hit rate per reply, and sees when a host left `cache`
 *
 * .note = `family` is a keyed hash of the model and the prompt prefix, never prompt text
 * .note = `hit` is a share, never a yes or no: the part of the prompt read from cache
 * .note = `warm` is true when this machine served the same head on the same host
 *         before this ask was sent, within 5 min
 * .note = `flagged` names the host this reply left flagged, else null; a flagged
 *         host fails `cache` on this machine until it reads, or 7 days
 * .note = `recorded` is false when this machine's disk could not hold the warm
 *         and flag records for this reply. the reply is still served; `warm`
 *         then reads false and no host is flagged by it
 */
export type SupplyCacheReport = {
  family: string;
  tokens: { prompt: number; cached: number };
  hit: number; // cached / prompt, 0 to 1; 0 when the reply billed no prompt tokens
  warm: boolean;
  flagged: string | null;
  recorded: boolean;
};
