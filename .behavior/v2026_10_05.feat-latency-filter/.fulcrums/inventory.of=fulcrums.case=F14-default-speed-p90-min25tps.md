# F14 — the default speed spread bound: `speed.p90=min25tps`

- **the fork:** no default speed percentile · `speed.p90=min20tps` · `min25tps` · `min30tps` · `min40tps`
- **taken:** `speed.p90=min25tps`. default segment: `floor&speed=min50tps&speed.p90=min25tps&latency=max21s&privacy=full`
- **the table (05:52 read, speed-qualified hosts, hosts excluded by each candidate):**

  | tier | qualified | ≥20 | ≥25 | ≥30 | lowest estimated p90 |
  |---|---|---|---|---|---|
  | flash | 21 | 0 | 0 | 0 | `deepinfra/fp8` 36.7 (≥40 would exclude `wafer` 38.4, the floor pick, and `deepinfra`) |
  | pro | 11 | 0 | 0 | 0 | `phala` 31.7 |
  | kimi-k3 | 10 | 0 | 0 | 1 (`inference-net/fp4` 28.1) | 28.1 |
  | glm-5.3 | 36 | 0 | 0 | 1 (`venice` 26.2, already past latency) | 26.2 |
  | glm-5.3-flash | 6 | 0 | 0 | 1 (`parasail/fp4` 28.0) | 28.0 |

- **🔴 loud:** the 25 default excludes no host on any tier, and no floor pick; it trims no tier by more than half. it is inert today. at 15:06 `phala` reads estimated 25.0 and passes by 0.04 — the crawl clock (F19) is what catches its slow calls (case=10)
- **why 25 and not 30:** 30 would exclude one host on each of three tiers on a read where the estimate already runs low on one-cluster hosts (F13); 25 is a floor against a collapsed host, not a trim
- **rework:** clean — one word in the default segment
- **confidence:** 70%
- **where:** the default segment constant; the readme
- **verdict:** superseded by F24, 2026-12-25 — the estimate this default read failed a 30-call calibration (2026-10-06); the default is `speed.p90=min50tps` on the observed record
