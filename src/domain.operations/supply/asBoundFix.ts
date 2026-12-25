/**
 * .what = a bound value, rounded the way that still admits the host it was read from
 * .why = a pasted fix must serve (case=3): an upper bound rounds up, a lower bound down
 */
const asBoundValueRounded = (input: {
  direction: 'max' | 'min';
  value: number;
  step: number;
}): number => {
  const scaled = input.value / input.step;
  const rounded =
    input.direction === 'max'
      ? Math.ceil(scaled - 1e-9)
      : Math.floor(scaled + 1e-9);
  return Number((rounded * input.step).toFixed(6));
};

/**
 * .what = the fix line for a bound word that emptied the set: the bound that admits the best host
 * .why = case=3 promises a fix a caller can paste — the word, with the value that would admit the
 *        best host seen, named with the figure it read and that figure's source (F16)
 *
 * .note = latency rounds up to a tenth of a second; speed and uptime round down to a whole unit
 * .note = no host with a figure → the direction alone, since no number can be honest
 */
export const asBoundFix = (input: {
  word: string; // the key as the slug would write it, e.g. `latency.p90`, `speed`, `speed.p90`, `uptime`
  direction: 'max' | 'min';
  unit: 's' | 'tps' | 'pct';
  best: { tag: string; value: number; figure: string } | null; // value in the unit; figure names its source
}): string => {
  if (!input.best)
    return input.direction === 'max'
      ? 'fix: raise the latency bound where the count reaches 0, or drop it'
      : 'fix: lower the bound where the count reaches 0, or drop it';
  const value = asBoundValueRounded({
    direction: input.direction,
    value: input.best.value,
    step: input.unit === 's' ? 0.1 : 1,
  });
  return `fix: ${input.word}=${input.direction}${value}${input.unit} admits ${input.best.tag}, the best host seen (${input.best.figure}); or drop the word`;
};
