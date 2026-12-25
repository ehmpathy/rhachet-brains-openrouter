# F30 — the 15s no-chunk clock reports as main's `stalled`, and caps with every cancel

- **the fork:** keep a separate `stall` fault beside main's `stalled` (no whole reply in 10 min) · fold
  both into `stalled`. keep main's "two stalls stop the walk" beside a one-fallback cancel cap · one
  cap over latent, crawl, and stalled
- **taken:** one word, `stalled` = the host went silent: no chunk for 15s, or no whole reply inside
  the 10 min bound. one cap: a second cancel of any kind stops the walk, via main's exhausted error,
  which names the hosts left untried
- **why, at the time:**
  - `stall` and `stalled` are one sense in two words; a reader could not tell them apart
  - main's cap (two stalls) and the vision's cap (one fallback per cancel) agree in count: both stop
    at the second, so one counter (`getOneCancelCount`) serves both
  - the link check runs on all three, so a 10 min stall no longer blames a host for the
    caller's own network
- **rework:** clean — the outcome name and one counter
- **confidence:** 80% — main's 10 min stall now runs the link check too, a change the v0.2.0 author
  did not ask for
- **where:** `HostFault.ts` (`HOST_FAULTS_CANCEL`), `HostFaultError.ts`, `getOneCancelCount.ts`,
  `getOneFloorCompletion.ts`, `SupplyTime.ts` (cause `stalled`)
- **verdict:** open
