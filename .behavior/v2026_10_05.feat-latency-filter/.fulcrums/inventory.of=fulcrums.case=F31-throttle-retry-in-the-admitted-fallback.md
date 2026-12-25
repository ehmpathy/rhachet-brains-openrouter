# F31 — the throttle retry runs inside the admitted set's fallback walk too

- **the fork:** wait out `retry-after` only on a `floor` ask · in any walk, the admitted set's
  fallback walk included
- **taken:** any walk. the admitted set falls back to the floor walk when a marked fault names no
  host; that walk owes the same 3 sends a floor ask does
- **why, at the time:**
  - a 429 never bills, so a generous retry is free (`define.ask-cost-is-input-bound`)
  - the floor walk is one operation; a branch on who called it would add a path for no gain
    (`rule.require.fewer-paths-via-idempotency`)
- **rework:** clean — one condition in `isThrottleRetryOwed`
- **confidence:** 70% — the admitted set's own unit case now waits a throttle out, a behavior main
  did not have
- **where:** `getOneFloorCompletion.ts`, `getOneAdmittedSetCompletion.test.ts` [case12][t1]
- **verdict:** open
