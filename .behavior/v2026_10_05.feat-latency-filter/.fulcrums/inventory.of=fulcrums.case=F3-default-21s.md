# F3 — default bound = 21s, at p99

- **the fork:** each row below, against the 21 flash hosts that keep `speed>=50tps` (probe 2026-10-05, `appendix/research.latency-probe.v2026_10_05.json`):

  | bound | flash hosts excluded |
  |---|---|
  | p90 ≤ 10s | 0 of 21 |
  | p99 ≤ 10s | 9 of 21 — `deepseek`'s own host at 10.1s among them; also 3 of 11 pro |
  | **p99 ≤ 21s** | **6 of 21** |
  | p99 ≤ 30s | 3 of 21 |
  | p99 ≤ 60s | 0 of 21 |

- **taken:** p99 ≤ 21s, by the wisher's rule
- **evidence at 21s:**
  - flash: excludes `novita` 22.8s, `alibaba` 23.1s, `parasail` 29.7s, `fireworks/us` 34.4s, `gmicloud` 36.5s, `baseten` 48.1s. keeps `together` 15.9s, `siliconflow` 17.1s, and every host under 10s — `wafer`, the floor pick, at 9.3s. so the flash pick and its cost hold
  - pro: excludes 1 of 11 (`siliconflow` 26.8s); `wafer` at 18.5s stays
  - kimi-k3: excludes 2 of 10 (`amazon-bedrock` 32.3s, `modal/mxfp4` 33.0s)
  - glm-5.3: excludes `wafer` (67.4s, 66 tok/s) and `wafer/us` (49.4s, 72 tok/s) — privacy not yet read for either
  - a tighter default raises the chance a tier refuses outright on a bad half hour — a refusal is a sharper failure than a slow answer
- **rework:** clean — one constant
- **confidence:** ruled
- **where:** `SUPPLY_FILTERS_DEFAULT_SEGMENT`
- **verdict:** ruled by the wisher 2026-10-05 — `latency=max21s`, checked at p99
- **🟡 reopened by evidence, 2026-10-12** (`appendix/research.timeseries-figures.v2026_10_06.jsonl`):
  `together` read p99 25.1–30.9s for 30 min while its p90 sat at 1.4–2.4s and it served every one
  of our calls at ~210 tok/s, the fastest and steadiest host. the default would have excluded it.
  `deepinfra/fp8` p99 swung 9.8–14.3s (±30% per refresh) with no bad call. ⇒ p99 tracks the
  slowest 1% of other callers' requests (likely huge prompts or queued work), not our call. the
  ruling stands until the wisher reads Q13: keep p99 21s · `latency.p90=max5s` · p99 ~35s
- **director rhachet-ktlo, 2026-12-25:** the 21s p99 default stays as the wisher set it. the night
  data and the driver's lean (`latency.p90=max5s`) are passed to the wisher; the drive does not wait
  on it
- **verdict — director rhachet-ktlo, 2026-12-25 (the send that settled Q13):** "the latency default
  is settled: latency.p90=max5s, in place of p99 at 21s." the default segment reads
  `floor&speed.p90=min50tps&latency.p90=max5s&uptime=min98pct&privacy=full`. the latent clock reads
  the highest percentile written, so it fires at 5s plus the prompt's read time
