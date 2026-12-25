# F18 — the latent clock: the slug's latency bound plus the prompt's read time

- **the fork:** the slug's latency bound alone · the bound plus input tokens ÷ a read rate · the
  served host's reported p99 · a multiple of its reported p50
- **taken:** the slug's latency bound (the p99 bound when several latency words are written; with
  p99 absent, the highest written percentile) **plus input tokens ÷ 10k tok/s**. default: 21s +
  read time; a 500k prompt waits 71s. a keepalive comment line is not a token
- **why, at the time:**
  - the bound alone would kill a healthy 500k-token ask mid-read: `wafer` took ~10s to read 228k
    tokens (`appendix/research.read-rate-probe.v2026_10_06.json`), so ~22s for 500k — past 21s
    before any fault. that cancel is the costliest waste there is
  - measured read rates at 228k: `together` ~85k tok/s, `deepinfra/fp8` ~50k, `wafer` ~23k. 10k
    is a 2× margin under the slowest
  - the reported latency already holds other callers' prompts, so the bound covers a typical read;
    the read term covers ours
- **flag:** a slug with no latency word has no latent clock; the stall clock still runs
- **rework:** clean — one rule and one constant
- **confidence:** 75% — the 10k rate rests on three hosts at one size
- **where:** the clock module
- **verdict:** —
