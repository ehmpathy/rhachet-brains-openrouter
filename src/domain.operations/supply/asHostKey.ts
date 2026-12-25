/**
 * .what = a per-process store's key for one host of one model
 * .why = a host's record on one model says naught of its record on another
 */
export const asHostKey = (input: { model: string; tag: string }): string =>
  `${input.model} ${input.tag}`;
