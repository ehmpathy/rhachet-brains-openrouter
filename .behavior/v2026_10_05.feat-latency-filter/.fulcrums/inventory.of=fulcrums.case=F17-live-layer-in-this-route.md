# F17 — the live cancel-and-move joins this route

- **the goal, from the wisher:** never let our brain consumers get hit with an outage from a supplier
- **the fork:** preflight bounds only, a deadline in a later route (F7) · a live guard in this route
- **taken:** a live guard in this route.
  - every ask streams; the reply, tool calls, and json-schema replies assemble from deltas; usage arrives in the last chunk
  - three clocks: `latent` (F18), `crawl` (F19), `stall` (F20)
  - on a cancel: abort, run the link check (F23), record the hop, skip the host locally (F21), walk the same cheapest-first qualified list
  - hop outcomes gain `latent` · `crawl` · `stall`
  - one fallback per quality cancel; 429s keep the extant walk (F22)
  - the diagnosis reads the stream and becomes exact (F11)
- **evidence:** the measured slow asks are stalls past every host's p99 (F7); the preflight alone cannot see one call
- **cost:** the core ask path changes from non-stream to stream (`getOneFloorCompletion.ts` types the non-stream params today); a cancel bills (F22)
- **rework:** dirty in the ask path — every caller's reply now assembles from a stream. clean in the contract — no slug word changes
- **confidence:** ruled
- **where:** `getOneFloorCompletion.ts`, `FloorAttempt.ts`, `asStepOutcome`, a new clock module, the link check
- **verdict:** ruled by the wisher 2026-10-05 — reverses F7
