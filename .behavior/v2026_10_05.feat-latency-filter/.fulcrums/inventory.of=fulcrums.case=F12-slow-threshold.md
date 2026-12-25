# F12 — the slow threshold, and the cause order

- **the fork:** `totalMs > max(3 × expectedMs, expectedMs + 10s)` · a flat bound (e.g. 30s) · a ratio alone (3×) · the host's reported p99 plus the length term
- **taken:** an ask is **slow** when observed `totalMs > max(3 × expectedMs, expectedMs + 3s)`. the ratio scales with a long answer; the 3s floor keeps a short ask quiet through ordinary jitter. `expectedMs` = reported p50 latency + input tokens ÷ 10k tok/s + output tokens ÷ reported p50 throughput
- **revised 2026-12-25:** the floor went 10s → 3s, and `expectedMs` gained the read term. the live clocks now name the cause of a bad call directly, so the log threshold only governs which served asks earn a line; +3s was offered to the wisher and left unanswered (best guess)
- **the cause, in order:**
  1. slow → the term that holds the most of the excess: the hops before the served call (`walk`), the observed first token past the reported p50 latency (`latent`), the observed gaps over 2s (`stall`), the rest of the stream past output ÷ reported p50 speed (`crawl`)
  2. not slow, and observed speed under the slug's bare speed bound → `crawl` (served: above the crawl floor, or past the 15% mark)
  3. not slow, and the estimated length term ≥ 10s → `length` — a long ask its own answer explains
  4. otherwise → `within`, no log line
- **why `length` sits inside the threshold:** `expectedMs` already holds the length term, so a past-threshold ask is never explained by its length. `length` names the ask that is long and expected
- **evidence (`appendix/research.ttft-probe.v2026_10_05.json`):** `wafer` short ask #1 took 5.4s for 19 output tokens with a 4.3s gap, expected ≈ 1.1s. under the 3s floor its threshold is 4.1s, so it reads slow and logs `cause: stall` (case=8 `[t6]`) — the line a maintainer wants for a 4.3s pause in a 19-token reply. `fireworks` run 7 served at an observed 42.7 tok/s under a 50 bound, not slow → `crawl` (case=8)
- **cost of the floor:** a 4–10s wait on a short ask goes unlogged. the record still carries totalMs and expectedMs
- **rework:** clean — two constants and one rule order in the classifier
- **confidence:** 75%. tune once the record has run in prod a while
- **where:** the cause classifier
- **verdict:** —
