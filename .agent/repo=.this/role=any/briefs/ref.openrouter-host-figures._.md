# ref.openrouter-host-figures

## .what

openrouter reports a performance figure set per host (endpoint) on
`GET /api/v1/models/{author}/{model}/endpoints`. this package reads them to decide which hosts may
serve an ask. this cluster records what each figure means, as measured live, not as documented.

| figure | field | window | unit | worse direction |
|---|---|---|---|---|
| latency | `latency_last_30m.{p50,p75,p90,p99}` | 30 min | ms to first token | higher percentile = slower |
| throughput | `throughput_last_30m.{p50,p75,p90,p99}` | 30 min | output tok/s | 🔴 higher percentile = **faster** |
| uptime | `uptime_last_5m` · `uptime_last_30m` · `uptime_last_1d` | 5 min · 30 min · 1 day | percent | lower |
| per workload | `perf_last_30m_by_workload.text_generation.{latency,throughput,request_count}` | 30 min | as above | as above |

## .facts that hold across every probe

- **auth required.** latency and throughput read `null` on an unauthenticated read.
- **no window past 30 min** for latency or throughput. no history api. longer charts exist only
  inside the model-page html — an unsupported scrape. a longer view must be built from our own
  snapshots.
- **some hosts report `null`** (5 of 149 on 2026-10-05). each such host reports `null` throughput
  too. treat as unmeasured, never as fast.
- **`perf_last_30m_by_workload.text_generation`** repeated the top-level figures on every row read;
  one workload bucket exists today.
- **no per-endpoint cancel field.** stream-cancel support is not in the row — see
  `ref.openrouter-stream-cancel`.

## .every figure names its source

| source | what | example |
|---|---|---|
| reported | openrouter publishes it | `latency_last_30m.p99` |
| estimated | we derive it from reported figures | slow-end speed `p50² ÷ p90` |
| observed | we measure it on our own call | time to first token from our clock |

## .zoom-ins

- `ref.openrouter-host-figures.latency.md` — latency is time to first token; prompt size moves it
  little
- `ref.openrouter-host-figures.throughput.md` — the percentiles ascend to the fast end; the slow
  end must be estimated; two-cluster hosts hide behind a fine median
- `ref.openrouter-host-figures.call-record.md` — the per-call record and the reply usage

## .evidence

`.behavior/v2026_10_05.feat-latency-filter/appendix/research.*.v2026_10_05.json`, probed live
2026-10-05.
