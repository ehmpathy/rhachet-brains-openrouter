# F22 — the fallback caps, and why they differ

- **the fork:** no cap · one cap for every hop · separate caps for quality cancels and throttles
- **taken:**
  - a quality cancel (`latent` · `crawl` · `stall`) gets **exactly one** fallback supplier. a second quality cancel runs the link check (F23) and aborts with a `MalfunctionError`: a deeper layer is broken, the layer named, both hops' diagnosis attached (case=13)
  - a 429 throttle is not a quality cancel. it keeps the extant walk, gets **at least 3 attempts**, and never counts toward the cap
  - with fewer than 3 qualified hosts, a throttled host is re-tried after its `retry-after` until 3 attempts, then `getOneFloorExhaustedError` (case=16). `asRetryAfter` reads the header today and never waits on it
- **why they differ — the bill:** a 429 never bills; the host refused before any work, so the walk is generous. a cancel bills the prompt in full, the tokens before the abort, and a short overshoot — `ref.openrouter-stream-cancel` measured 33–120 completion tokens billed on five flash hosts, `cancelled: true`, hop status 499; the endpoints api has no per-endpoint cancel field. each quality fallback costs money, so the walk is tight
- **refs:** `.agent/repo=.this/role=any/briefs/ref.openrouter-stream-cancel.md`; the `ref.openrouter-host-figures.*` cluster
- **caveat:** re-probe a host the cancel table does not name; a host that ignores the abort bills its full reply (case=17)
- **rework:** clean — two counters in the walk
- **confidence:** ruled (cap = 1, 429s not counted, ≥ 3 throttle attempts). the < 3-host `retry-after` retry: best guess, 70%
- **where:** `getOneFloorCompletion.ts`, `asRetryAfter`
- **verdict:** ruled by the wisher 2026-10-05, except the < 3-host retry shape
