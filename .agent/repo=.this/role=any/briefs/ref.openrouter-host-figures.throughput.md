# ref.openrouter-host-figures.throughput

> host F = an openrouter host whose name this repo's identity clamp forbids, since it is also the predecessor provider's name. its real tag is in the route appendix cited here.

zoom of `ref.openrouter-host-figures._.md`.

## .what

`throughput_last_30m.pN` = the Nth percentile of output tok/s per call, last 30 min.

🔴 **it is not decode speed.** since late 2025, openrouter counts the wait for the first token in
each request's throughput, so that a host cannot inflate its figure via bursts of held tokens
(https://x.com/OpenRouterAI/status/2005707622020964412). so one request's figure is
≈ `output tokens ÷ (time to first token + stream time)`, over **every caller's** requests:

- a host with a slow first token, or callers with short replies, reads slow even when it streams
  fast (alibaba read p50 62; our calls streamed at ~160)
- the spread between p50 and p90 mixes reply length and first-token wait with stream speed — it
  is no decode-speed tail, so the mirror estimate below misreads it
- the figure pools tens of thousands of requests (`perf_last_30m_by_workload.text_generation.request_count`:
  3k–344k per host per 30 min); a dip that hits one caller for a few minutes barely moves it
- `uptime_*` excludes rate-limited requests, so no published figure shows a host's 429 rate

openrouter's own soft prefs (`preferred_min_throughput`, `preferred_max_latency`) read a
**5-minute** window, per its routing docs — fresher than the 30-min figures the endpoints api
exposes.

🔴 **the percentiles ascend: p90 and p99 are the FAST end.** wafer reported p50 67 · p75 86 ·
p90 105 · p99 142. our observed per-call speeds agree: their median ≈ reported p50, their fastest
≈ reported p90.

🔴 **openrouter's provider-selection docs say the opposite.** for the soft
`preferred_min_throughput`, they define "p90: 90% of requests perform better than this value" —
the slow end (https://openrouter.ai/docs/features/provider-routing). the endpoints api does not
follow that sense. trust the measured direction; re-probe if openrouter changes either.

⇒ openrouter reports **no slow-end throughput figure.** a bare `speed=min50tps` check reads p50,
the slowest figure on offer.

## .the median hides erratic hosts — measured 2026-10-05

10 streamed calls per host, ~400 output tokens each:

| host (flash) | reported p50 / p90 | observed tok/s | calls under 50 |
|---|---|---|---|
| phala | 52 / 108 | 16 18 20 22 22 · 82 83 96 102 113 | 5 of 10 |
| inference-net | 47 / 111 | 23 41 41 44 45 50 51 54 59 62 | 5 of 10 |
| host F | 53 / 87 | 43–70 | 3 of 10 |
| streamlake (pro) | 48 / 66 | 42–65 | 3 of 10 |

phala splits in two clusters, ~20 and ~100 tok/s. its median sits between them and passes
`min50tps`. that is the shape behind single calls at 19 tok/s on a host that passes the speed
check. morph has the same wide shape (flash p50 34 / p90 70) and a median that moves across reads.

## .the slow-end estimate

mirror the fast half about the median, on a log scale: `estimated pN = p50² ÷ reported pN`.

| host | p90 ÷ p50 | estimated p90 | observed slowest |
|---|---|---|---|
| phala | 2.1 | 25 | 16–22 — 🔴 the estimate runs high |
| inference-net | 2.4 | 20 | 23 |
| host F | 1.6 | 32 | 43 |
| streamlake | 1.4 | 35 | 42 |

- on a single-cluster host it ran conservative.
- on a two-cluster host it ran high — the mirror cannot see the second cluster. it still flags
  phala far below 50.
- ⇒ always label it **estimated**. never show it as reported.

## 🔴 .the reported figures mis-rank hosts — measured 2026-10-06

30 streamed calls per host (~600 output tokens), one at a time, right after a figures read
(`appendix/research.calibration-probe.v2026_10_06.json` in the latency route):

| host | reported p50 / p90 | estimated slow end | observed tok/s, min · median · max | calls under 25 |
|---|---|---|---|---|
| alibaba | 62 / 122 | 31.5 | 133 · 160 · 197 | 0 of 30 |
| siliconflow/fp8 | 73 / 137 | 38.9 | 110 · 127 · 182 | 0 of 30 |
| streamlake/fp8 | 84 / 177 | 39.9 | 110 · 125 · 143 | 0 of 30 |
| phala | 51 / 119 | 21.8 | 25 · 41 · 114 | 0 of 30 |
| relace | 76 / 122 | 47.3 | 23 · 52 · 116 | 3 of 23 · plus 7 throttled |
| wafer | 80 / 123 | 52.0 | 11 · 32 · 84 | 11 of 30 — it degraded mid-run |

- the three hosts the estimate ranked riskiest served fastest and steadiest; the two it ranked
  safest crawled worst
- the reported figure lags: wafer read healthy at the start and crawled within ~10 calls; a 30-min
  window cannot see that for many minutes
- ⇒ the estimate screens out hosts whose reported spread is extreme; it does not predict which
  host will crawl next. only an observed record of our own calls does

## ✅ .read as end-to-end, the figure predicts — measured 2026-10-06 and 2026-10-12

4 blocks of 9 min, 8 hosts, a call per host every ~5s, figures read each minute
(`appendix/research.timeseries-{figures,calls,refreshes}.v2026_10_06.jsonl` in the latency route):

- **the figures refresh about every 5 min** — a 30-min window, recomputed. a 30-min cache drops
  five refreshes; read every 5 min
- **level:** reported p50 matched our end-to-end median within ~±30% on every host, both days
  (deepinfra 62–70 vs 58–79 · together ~210 vs ~210). compare end-to-end with end-to-end; a
  stream-only speed reads ~1.5–2× higher and looks like a mismatch
- **trend:** a healthy host's p50 moved ±3% per refresh, never past ±7% over 30 min. a degraded
  host slid: wafer −13% in one refresh (2026-10-06, calls paused 6–20s); phala 116 → 93, −20%
  over 25 min (2026-10-12, its end-to-end median fell ~97 → ~70)
- **lead or lag:** the figure lags onset by ~5–10 min — it never leads. but a degradation
  persisted 20+ min both times, so a slide seen now predicts the next 20 min
- **latency p99 is noisy, and other callers' prompts inflate it:** deepinfra's p99 swung ±30% per
  refresh with zero bad calls; together read p99 25–31s while it served every one of our calls at
  ~210 tok/s. a hard p99 bound can exclude the best host

## .a crawl is a pause, not a slow drip

- healthy calls: the longest gap between chunks stayed under ~1.4s
- crawled calls: one or a few long pauses — 3s to 21.7s — between bursts at normal pace
  (wafer: 8 calls with a gap over 14s)
- ⇒ the gap clock sees a crawl as early as an average-speed read does, and often earlier

## .a chunk is not a token

~2.3 output tokens per content chunk on every host measured (≈600 tokens in ≈250 chunks). count
tokens from the reply's `usage`, or estimate from characters; never count chunks as tokens.

## .see also

- `ref.openrouter-host-figures.latency.md`
- `ref.openrouter-stream-cancel.md` — an observed crawl can be cut short; the estimate cannot
