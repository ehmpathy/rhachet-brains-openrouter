# F24 — `speed.pN` reads our own calls; the default is `speed.p90=min50tps`

- **the fork:** keep the estimate p50² ÷ reported pN (F13's source) · drop `speed.pN` and keep bare
  `speed=min50tps` · `speed.pN` reads the observed record, with the reported p50 as its floor until
  the record is deep enough · hand the check to openrouter's soft `preferred_min_throughput`
- **taken:** the observed record. a host with ≥ 10 recent calls in this process passes
  `speed.p90=min{N}tps` when the 10th-percentile stream speed of those calls is ≥ N. below 10
  calls, the reported p50 must clear N. the default segment drops bare `speed` and carries
  `speed.p90=min50tps`
- **why, at the time:**
  - the wisher ruled toward `speed.p90` alone ("convert completely to speed.p90, no more
    speed=min50tps"), asked for p90 support after the estimate failed, and ruled `relace` must stay
  - the estimate failed live: 30 calls per host ranked hosts close to backwards (`alibaba` est 31.5,
    0 crawls; `wafer` est 52, 11 of 30 crawls). openrouter's throughput is end-to-end and pooled, so
    its p50–p90 spread mixes reply length and first-token wait with stream speed
  - openrouter publishes no slow end; our own calls are the only true source of one
  - the reported p50 is end-to-end, so it reads low against stream speed: a safe floor below 10
    calls. `relace` (reported p50 69–115) passes it
- **rework:** clean — the check's source and one constant (10 calls)
- **confidence:** 60% — the wisher has not ruled the observed source; a short-lived process rarely
  reaches 10 calls per host, so in tests the word behaves as `speed=min50tps`
- **where:** `getAllQualifiedEndpoints.ts` (the check), the host record (F21), the default segment
- **supersedes:** F13's source (the estimate) and F14 (`speed.p90=min25tps`)
- **verdict:** director rhachet-ktlo, 2026-12-25 — the driver's to settle, with the reported p50 as
  fallback. settled as taken, at 60%
