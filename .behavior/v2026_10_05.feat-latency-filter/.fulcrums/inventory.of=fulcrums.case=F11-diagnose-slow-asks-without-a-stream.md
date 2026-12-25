# F11 — diagnose slow asks in this route, from the stream

- **the fork:** diagnose in this route, from what a non-stream ask already holds · diagnose from a stream · no diagnosis
- **taken:** diagnose in this route. first ruled non-stream; once F17 put every ask on a stream, the diagnosis reads the stream and becomes exact. each ask's output carries `output.supply.time` (name a best guess), grouped by source (F16), built with no extra network call:
  - `reported`: the served host's latency p50 · p99 and throughput p50 · p90 at pick time, from the cached endpoints read
  - `estimated`: the slow-end speed; `expectedMs` = reported p50 latency + output tokens ÷ reported p50 throughput
  - `observed`: totalMs, firstTokenMs, speedTps, widestGapMs, tokens from the last chunk's usage, each hop with its outcome, ms and figures, the link check's verdict if one ran
  - `cause` ∈ `within` · `walk` · `length` · `latent` · `crawl` · `stall` (F12), and one log line when cause ≠ `within`
- **the split:** the stream places a wait. `stall` splits into stall-start, named `latent`, and stall-mid, named `stall` — one word per shape, the same words the clocks and hop outcomes use
- **the name:** `time`, a plain noun — the package forbids gerunds in names
- **rework:** clean — one pure classifier, one field on `SupplyReport`, one log line
- **confidence:** ruled (the record's name and the log channel: best guesses)
- **where:** `getOneSuppliedCompletion.ts` (assembles the record), `SupplyReport.ts`, `FloorAttempt.ts` (ms and figures per hop), a new pure classifier
- **verdict:** ruled by the wisher 2026-10-05 — diagnosis in this route; made exact from the stream by F17
