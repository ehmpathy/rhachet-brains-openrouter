# F6 — `latency_last_30m` = time to first token, in ms

- **the fork:** time to first token · total time of the request
- **taken:** time to first token, ms. the figures fit only that read: p50 of 250ms–5.8s on flash, where a whole tally ask took 2–10s live
- **verified, live probe 2026-10-05** (`appendix/research.ttft-probe.v2026_10_05.json`; deepseek-v4.1-flash, streamed asks pinned to `wafer`, `together`, `deepinfra/fp8`):
  - openrouter's per-call record carries `latency` (ms to first token on the host) beside `generation_time`. on `together`: record latency 104ms, our own first-chunk clock 169ms (≈65ms is network and openrouter), `generation_time` 158ms
  - our first-chunk times sit inside each host's published percentiles: `wafer` 241–1038ms vs published p50 824ms; `together` 169–231ms vs p50 288ms; `deepinfra/fp8` 226–468ms vs p50 1138ms
- **rework:** clean — the word's sense in the readme; the unit check in the cast
- **confidence:** verified
- **where:** readme, `asOpenRouterEndpoints.ts`
- **verdict:** verified by live probe 2026-10-05
