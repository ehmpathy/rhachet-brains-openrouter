# F13 — speed percentiles read an estimated figure

- **the fork:** `speed.pN` reads openrouter's reported `throughput_last_30m.pN` · `speed.pN` reads an estimate of the slow end · no speed percentile at all
- **the conflict:** openrouter's throughput percentiles ascend — p90 is the fast end — while its docs define "p90: 90% of requests perform better" for `preferred_min_throughput`. read as reported, `speed.p90` would admit every host it means to screen
- **taken:** one sense of `pN` for both measures: **N% of calls are at least this good.**
  - bare `speed=min{N}tps` reads the reported p50; `speed.p50` ≡ bare
  - `speed.p75` · `speed.p90` · `speed.p99` check the estimate p50² ÷ reported pN, labeled `estimated` in every step, refusal, and line (F16)
  - a null percentile fails the step (F9)
  - the readme explains the estimate in one line, and its miss on a two-cluster host
- **evidence (`appendix/research.speed-tail-probe.v2026_10_05.json`, 15:06):** the estimate runs low on one-cluster hosts — `inference-net` 19.9 vs observed slowest 23; `fireworks` 32.3 vs 42.7; `streamlake` 35.0 vs 42.2 — and high on two-cluster `phala`, 25.0 vs observed 16.3
- **rework:** clean — the estimate is one pure transformer; the step reads it
- **confidence:** ruled
- **where:** `asSupplyFilters.ts`, `getAllQualifiedEndpoints.ts`, a new estimate transformer
- **verdict:** ruled by the wisher 2026-10-05
- **source superseded by F24, 2026-12-25:** the one sense of `pN` and the percentile key stand; the
  estimate does not. a 30-call calibration (2026-10-06) showed it ranks hosts close to backwards,
  since openrouter's throughput is end-to-end and pooled. `speed.p{75,90,99}` read the observed
  record, with the reported p50 as the floor until the record holds 10 calls
