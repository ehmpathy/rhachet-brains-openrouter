import { type IsoDuration, toMilliseconds } from 'iso-time';

import type { ObservedCall } from '../../domain.objects/ObservedCall';

/**
 * .what = seconds, to one decimal
 * .why = every observed figure reads time the same way
 */
const asSec = (input: { duration: IsoDuration }): string =>
  `${(toMilliseconds(input.duration) / 1000).toFixed(1)}s`;

/**
 * .what = what a streamed hop showed, as one phrase labeled observed
 * .why = the exhausted error, the link refusal, and the log line each name a
 *        cancel's figures; one phrase keeps the three in step (F16)
 *
 * .note = a hop with no stream (a throttle, a refusal) reads as dashes; a stream
 *         that sent no token reads `first token none`
 */
export const asObservedPhrase = (input: {
  observed: ObservedCall | null;
}): string => {
  const { observed } = input;
  if (!observed)
    return 'observed first token —, — tok/s, widest gap —, — total';
  const firstToken =
    observed.firstToken === null
      ? 'none'
      : asSec({ duration: observed.firstToken });
  return `observed first token ${firstToken}, ${observed.speedTps ?? '—'} tok/s, widest gap ${asSec({ duration: observed.widestGap })}, ${asSec({ duration: observed.total })} total`;
};
