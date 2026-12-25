import { asSkipWhy } from './asSkipWhy';

/**
 * .what = the hosts that sit this ask out, each with why
 * .why = a log line names each skipped host and its reason (F11); a host that
 *        kept its place carries no skip; `why` drops the verdict's `skip: ` label,
 *        since the log line names the skip itself
 */
export const asSkippedHosts = (input: {
  verdicts: { endpoint: { tag: string }; skipped: string | null }[];
}): { tag: string; why: string }[] =>
  input.verdicts.flatMap((verdict) =>
    verdict.skipped === null
      ? []
      : [
          {
            tag: verdict.endpoint.tag,
            why: asSkipWhy({ skipped: verdict.skipped }),
          },
        ],
  );
