# F26 — a host whose reported p50 slides ≥ 10% skips the ask; reads cache 5 min

- **the fork:** read the level only (cache 30 min) · re-read every 5 min and skip on a slide ·
  hand freshness to openrouter's 5-min soft prefs
- **taken:** cache the endpoints read 5 min, keep the process's last reads, and skip a host whose
  reported p50 throughput sits ≥ 10% under its high over the last 30 min of reads
- **why, at the time:**
  - the wisher: "there's clearly dips in speed … we should be able to predict it based on
    openrouter stats"
  - figures refresh about every 5 min; a 30-min cache threw away five refreshes
  - healthy hosts moved ±3% per refresh, never past ±7% over 30 min; the two dips measured slid
    −13% in one refresh (`wafer`) and −20% over 25 min (`phala`)
  - the slide lags onset 5–10 min, but both dips lasted 20+ min
- **rework:** clean — one cache constant, one in-memory list, one threshold
- **confidence:** 65% — n=2 dips. a longer watch would tune the 10%
- **where:** `sdkOpenRouterEndpoints.ts` (cache), `getAllQualifiedEndpoints.ts` (the step)
- **verdict:** —
