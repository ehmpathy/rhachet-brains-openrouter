# F25 — the record skip and the expected-cost rank

- **the fork:** cheapest list price first (today) · a hard risk cutoff (exclude over 15% predicted
  fallback) · rank alone by `price × (1 + bad-call share)` · a record skip plus that rank
- **taken:**
  - **skip** a host with ≥ 2 bad calls in the last 15 min — a window count, never a decayed sum
    (two marks a minute apart decay to 1.96 and would never trip). it returns when the older of its
    last two bad calls passes 15 min
  - **rank** the rest by `list price × (1 + bad ÷ (bad + good + 2))`; the `+ 2` is a fixed prior of
    two good calls, so the share falls toward 0 as counts decay
  - **a bad call:** a quality cancel, a served call under the slug's speed floor, a served call with
    a gap over 3s, or a throttle
  - neither the skip nor the slide (F26) may empty the set; when they would, the skipped hosts
    return, ranked, and the log says so
- **why, at the time:**
  - the wisher ruled the slug words are the hard limits ("yes, exactly"); a predicted-risk cutoff
    is out. the skip reads observed calls, never a prediction
  - a rank alone cannot move a cheap host aside: the factor tops out below 2, and `wafer` lists at
    half `deepinfra/fp8`'s price. found by the catalog sync, 2026-12-25
  - a share of decayed counts alone never recovers: bad and total halve together. the fixed prior
    and the count-based skip both recover with time
  - 3s: healthy calls never paused past ~1.4s; crawled calls paused 3–22s
- **rework:** clean — one sort key, one skip, three constants
- **confidence:** 65% — the 2-call bar, the prior of 2, and equal weight for a throttle are guesses
- **where:** `getAllQualifiedEndpoints.ts`; the host record (F21)
- **verdict:** —
