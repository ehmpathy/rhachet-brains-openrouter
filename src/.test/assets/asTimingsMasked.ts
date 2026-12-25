/**
 * .what = the fields that hold a timing or a figure measured on this run
 * .why = a streamed call's observed figures vary per run; a snapshot masks them
 *
 * .note = reported `latency` is absent here: a fixture's reported figures are fixed
 */
const FIELDS_TIMED = [
  'total',
  'firstToken',
  'widestGap',
  'outputTokensEst',
  'speedTps',
  'walk',
  'expected',
];

/**
 * .what = whether a value is a measured figure: a number, or a duration object
 * .why = a count reads as a number; a time reads as an iso duration shape
 */
const isTimedValue = (input: { value: unknown }): boolean =>
  typeof input.value === 'number' ||
  (typeof input.value === 'object' &&
    input.value !== null &&
    'milliseconds' in input.value);

/**
 * .what = a message with each measured timing replaced by a fixed mark
 * .why = an error message carries its metadata as json, and its lines name
 *        seconds; both vary per run
 */
const asMessageMasked = (input: { message: string }): string =>
  input.message
    .replace(
      new RegExp(
        `("(?:${FIELDS_TIMED.join('|')})": )(?:[\\d.]+|\\{\\s*"milliseconds": [\\d.]+\\s*\\})`,
        'g',
      ),
      '$1"<measured>"',
    )
    .replace(/\d+\.\ds total/g, '<measured> total')
    .replace(/widest gap \d+\.\ds/g, 'widest gap <measured>')
    .replace(/first token \d+\.\ds/g, 'first token <measured>')
    .replace(/[\d.]+ tok\/s/g, '<measured> tok/s')
    .replace(/mid-reply, \d+s with no chunk/g, 'mid-reply, <measured> with no chunk');

/**
 * .what = a value with each measured timing replaced by a fixed mark
 * .why = a snapshot shows the shape of the record, never one run's clock
 *
 * .note = a null stays null, so a figure absent by design still reads absent
 * .note = a string is read as a message: its json metadata and its lines are masked
 */
export const asTimingsMasked = <T>(input: { value: T }): unknown => {
  if (typeof input.value === 'string')
    return asMessageMasked({ message: input.value });
  return JSON.parse(
    JSON.stringify(input.value, (key, value: unknown) =>
      FIELDS_TIMED.includes(key) && isTimedValue({ value })
        ? '<measured>'
        : value,
    ),
  );
};
