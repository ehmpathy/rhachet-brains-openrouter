# ref.openrouter-host-figures.latency

zoom of `ref.openrouter-host-figures._.md`.

## .what

`latency_last_30m.pN` = the Nth percentile of **time to first token**, in ms, across a host's
calls in the last 30 min. higher percentile = slower tail. p99 sees the stalls a busy host's
callers feel; p50 hides them.

## .measured 2026-10-05

- **it is time to first token.** openrouter's per-call record carries `latency` beside
  `generation_time`. on `together`: record `latency` 104ms, our first-chunk clock 169ms (≈65ms is
  network + openrouter), `generation_time` 158ms. our observed first-chunk times sit inside each
  host's reported percentiles (wafer 241–1038ms vs reported p50 824).
- **prompt size moves it little.** 22.5k input tokens vs 44: wafer 1.5s vs 0.2–1.0s · together
  0.4s vs 0.2s · deepinfra 0.8s vs 0.2–0.5s. a 21s bound does not penalize a large prompt.
- **the tail is wide and moves.** deepseek-v4.1-flash, 21 hosts at ≥ 50 tok/s: p99 spans 2.4s to
  48.1s. a host with few calls can cross a bound between two 30-min reads.
- **a normal first token does not mean a healthy reply.** a wafer ask: first thought chunk at
  1.0s, then a 4.3s gap, then content — 5.4s for 19 tokens. latency figures cannot see a stall
  after the first token; only an observed gap clock can.

## .see also

- `ref.openrouter-host-figures.throughput.md`
- `ref.openrouter-stream-cancel.md` — the cure for a stall the figures cannot see
