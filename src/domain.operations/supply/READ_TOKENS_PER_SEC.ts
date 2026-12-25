/**
 * .what = the read rate a long prompt is allowed before its first token, in tokens per second
 * .why = measured at 228k tokens: 2.5s · 4.8s · 10s on three hosts, ~23k to ~90k tok/s; 10k is a
 *        2× margin under the slowest (F18). the latent clock and the expected time read one rate,
 *        so a slow first token is judged the same way live and after the fact
 */
export const READ_TOKENS_PER_SEC = 10_000;
