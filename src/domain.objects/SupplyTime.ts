import type { IsoDuration } from 'iso-time';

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
    latency: { p50: IsoDuration | null; p99: IsoDuration | null };
    throughputTps: number | null;
    uptimePct: { last5m: number | null; last30m: number | null };
  } | null;
  estimated: { expected: IsoDuration | null };
  observed: {
    total: IsoDuration;
    firstToken: IsoDuration | null;
    speedTps: number | null;
    widestGap: IsoDuration;
    walk: IsoDuration; // the hops before the served call
    tokens: {
      input: number | null;
      output: number | null;
      reason: number | null;
    };
    linkVerdict: 'host' | null; // the link check's verdict, if a cancel ran one; else null
    badCallShareAtPick: number; // the served host's bad-call share in this process's record, at pick time
  };
  cause: 'within' | 'walk' | 'length' | 'latent' | 'crawl' | 'stalled';
};
