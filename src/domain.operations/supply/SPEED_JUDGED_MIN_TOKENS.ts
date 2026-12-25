/**
 * .what = the output a served call needs before its speed is judged
 * .why = a short reply's speed is noise: two chunks a beat apart read slow. the host record and
 *        the ask's cause read one threshold, so a call marked slow is the call named slow
 */
export const SPEED_JUDGED_MIN_TOKENS = 50;
