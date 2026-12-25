/**
 * .what = how long the stream waits on its read before it looks at the clocks again
 * .why = the read races the next deadline: the nearest clock or the bound, whichever
 *        is first; a fired clock waits 0ms, so a read that already settled still
 *        wins the race and a reply that landed is never misread as a cancel
 */
export const asStreamWaitMs = (input: {
  isFired: boolean;
  verdict: { waitMs: number | null };
  nowMs: number;
  boundMs: number;
}): number => {
  // a fired clock, or the bound, looks once more at a read already settled
  if (input.isFired) return 0;

  // else wait for the nearest clock, never past the bound
  const boundLeftMs = input.boundMs - input.nowMs;
  return Math.min(input.verdict.waitMs ?? boundLeftMs, boundLeftMs);
};
