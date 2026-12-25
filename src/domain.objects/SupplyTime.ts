/**
 * .what = how long an ask took, and why, grouped by the source of each figure
 * .why = a maintainer reads the cause of a slow ask from a line, not a debug
 *        session; every figure names its source (F11, F16)
 *
 * .note = `reported` is the served host's figures at pick time; `estimated` is
 *         derived from them; `observed` is what this ask showed
 * .note = `cause` is a verdict over figures, not a figure: within · walk ·
 *         length · latent · crawl · stalled (F12)
 */
export type SupplyTime = {
  reported: {
    latencyMs: { p50: number | null; p99: number | null };
    throughputTps: number | null;
    uptimePct: { last5m: number | null; last30m: number | null };
  } | null;
  estimated: { expectedMs: number | null };
  observed: {
    totalMs: number;
    firstTokenMs: number | null;
    speedTps: number | null;
    widestGapMs: number;
    walkMs: number; // the hops before the served call
    tokens: {
      input: number | null;
      output: number | null;
      reason: number | null;
    };
  };
  cause: 'within' | 'walk' | 'length' | 'latent' | 'crawl' | 'stalled';
};
