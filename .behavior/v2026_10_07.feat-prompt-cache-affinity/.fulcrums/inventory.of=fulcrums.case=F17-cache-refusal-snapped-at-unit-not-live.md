# F17 — the `cache` refusal is snapped at the unit grain, not through the built package

- **fork**: (a) snap the `cache` refusal's message where it is deterministic — `getAllQualifiedEndpoints.test`
  — and leave the acceptance suite to the refusals a live model can reach · (b) add an acceptance
  case that asks the built package for a `cache` slug the live catalog cannot serve
- **taken**: (a). (b) needs a live model whose funnel is emptied **at the `cache` step**, and the
  catalog offers none on demand: every tier model lists a cache read below input on most hosts
  (2026-12-25), so a `cache` slug on them serves. a model chosen today because it lacks one is a
  test that turns green, or red at a different step, the day a host adds a cache rate. the
  extant price refusal (case6) works live because `price.max=0.0001usd/M` empties at its own step
  on any model; no `cache` value has that property — the word takes no value
- **rework**: clean — one acceptance case, the day a stable live target exists
- **confidence**: 85% — the message, the funnel line, and the fix line are pure functions of the
  endpoint list, so the unit snapshot proves the same text the built package would print
- **where**: `getAllQualifiedEndpoints.test.ts` "a cache step that empties the set is refused
  before any call, and names the fix (case=7)" and its snapshot
- **verdict**: —
