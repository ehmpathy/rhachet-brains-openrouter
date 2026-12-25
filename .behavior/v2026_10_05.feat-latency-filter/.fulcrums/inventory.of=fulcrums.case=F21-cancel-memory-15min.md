# F21 — a per-process host record, half-life 15 min

- **the fork:** no memory · skip a cancelled host 15 min · a decayed per-host record of good and bad
  calls, per process or on disk
- **taken:** a per-process record per host tag and model: the time of each bad call (the skip's
  15-min window), decayed counts of good and bad calls (half-life 15 min, for the rank), and the
  stream speed of each served call. it feeds the rank (F25), the
  `speed.pN` words (F24), and the log. only a `supplier host` verdict (F23) or a served call writes
  it
- **why, at the time:**
  - the wisher ruled per process ("local memory per process would be great")
  - a blunt skip after one cancel over-punishes a blip and forgets a repeat offender; a decayed
    record does neither
  - the 15-min half-life: half the 30-min window openrouter reports on
- **rework:** clean — one in-memory store and one constant
- **confidence:** 70% — per process ruled; the half-life and the bad-call weights are guesses
- **where:** a module beside `getAllQualifiedEndpoints.ts`
- **verdict:** per process ruled by the wisher 2026-10-06
