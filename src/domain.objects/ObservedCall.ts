import type { IsoDuration } from 'iso-time';

/**
 * .what = what one streamed call showed, measured on our side
 * .why = the clocks decide from these figures, the record keeps them, and the
 *        time record reports them as `observed` (F16)
 *
 * .note = `firstToken` is null for a call that never sent a token
 * .note = `speedTps` is output after the first token ÷ time from first to last
 *         chunk; tokens read as characters ÷ 4, since a chunk holds ~2.3 tokens
 */
export type ObservedCall = {
  total: IsoDuration;
  firstToken: IsoDuration | null;
  speedTps: number | null;
  widestGap: IsoDuration;
  outputTokensEst: number;
};
