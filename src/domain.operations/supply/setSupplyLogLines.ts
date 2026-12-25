/**
 * .what = emits each supply log line as a warn
 * .why = the maintainer reads one line per cancel, skip, and slow ask (F11); the
 *        log is the caller's, so the lines reach whatever sink it holds
 */
export const setSupplyLogLines = (
  input: { lines: string[] },
  context: { log: { warn: (line: string) => void } },
): void => {
  input.lines.forEach((line) => context.log.warn(line));
};
