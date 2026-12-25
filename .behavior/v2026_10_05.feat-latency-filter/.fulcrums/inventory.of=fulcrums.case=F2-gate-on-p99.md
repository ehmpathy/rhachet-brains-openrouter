# F2 — the bound gates on the 30-min p99

- **the fork:** p50 (the wish: "read the same way speed is read … the p50") · p90 · p99 · a percentile in the word (`latency.p99=max21s`)
- **taken:** p99, by the wisher's rule. `speed` still reads the throughput p50; each word reads the percentile that fits its sense
- **the wisher's reason:** these hosts serve huge volume, so even a 1% tail is a steep cost. p99 sees the tail that stalls callers; p90 does not
- **evidence:** probe 2026-10-05 shows the percentiles diverge sharply per host. flash `wafer`: p50 920ms, p90 2.7s, p99 9.3s. flash `baseten`: p50 500ms, p90 5.1s, p99 48.1s — a host p90 admits and p99 excludes. at p90 ≤ 10s the default would exclude 0 of 21 speed-qualified flash hosts; at p99 the tail shows
- **bound:** p99 still misses a stall past every host's p99 (bhrain's 180s hangs on flash, where the max p99 is 62.6s); that is F7's ground. a p99 over 30 min is set by the slowest ~1% of calls, so a host with few calls can flicker across reads
- **rework:** clean — one field read in the cast; a later `latency.p50=` or `latency.p90=` word adds without a break
- **confidence:** ruled
- **where:** `asOpenRouterEndpoints.ts`, `getAllQualifiedEndpoints.ts`
- **verdict:** ruled by the wisher 2026-10-05 — p99
