/**
 * .what = a skip verdict's reason, with its leading `skip: ` label dropped
 * .why = a log line and a lifted-skip verdict each add their own label; the
 *        verdict's own label would read twice
 */
export const asSkipWhy = (input: { skipped: string }): string =>
  input.skipped.replace(/^skip: /, '');
