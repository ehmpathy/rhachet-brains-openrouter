import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';

/**
 * .what = the endpoints that keep every promise, less those that sit this ask out
 * .why = the record skip and the slide move hosts aside, but never empty the set:
 *        when every host that keeps its promises would sit out, they all return,
 *        and `skipsLifted` says so
 *
 * .note = the order of the verdicts is kept: they arrive ranked
 * .note = an empty result means no host kept every promise; the caller refuses it
 */
export const getOneQualifiedSet = (input: {
  verdicts: {
    endpoint: OpenRouterEndpoint;
    failed: string | null;
    skipped: string | null;
  }[];
}): { qualified: OpenRouterEndpoint[]; skipsLifted: boolean } => {
  // the hosts that keep every promise, then those of them that do not sit out
  const keptByWords = input.verdicts.filter((v) => v.failed === null);
  const keptBySkips = keptByWords.filter((v) => v.skipped === null);

  // when every kept host would sit out, the skips lift
  const skipsLifted = keptBySkips.length === 0;
  return {
    qualified: (skipsLifted ? keptByWords : keptBySkips).map((v) => v.endpoint),
    skipsLifted,
  };
};
