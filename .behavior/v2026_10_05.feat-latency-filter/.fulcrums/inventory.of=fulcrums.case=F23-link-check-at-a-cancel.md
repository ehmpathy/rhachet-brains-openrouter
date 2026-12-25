# F23 — a link check at a cancel names the layer at fault

- **the fork:** blame the host on every cancel · read the in-stream signal alone · a link check at the decision point
- **taken:** a link check at the decision point — after a clock fires and before the fallback, and again before the cap abort:
  - two reads with a 3s timeout: openrouter, and a neutral host (R5 picks it)
  - both answer → **supplier host**: walk, and write a memory entry (F21)
  - openrouter silent, neutral answers → **openrouter**: `MalfunctionError`, no memory entry (case=15)
  - both silent → **caller's network**: `ConstraintError`, no walk, no memory entry (case=14)
  - the in-stream signal enriches the verdict: keepalives with no tokens point at the host; total silence points at the link or openrouter
  - the post-hoc call record only enriches the line
  - the verdict is labeled `observed`
- **proof:** the verdict classifier is a pure caselist unit test; the link check is an integration test with a dependency-injected fetch aimed at a closed port — never a mock
- **rework:** clean — one communicator and one pure classifier
- **confidence:** ruled in intent; the mechanics (two reads, 3s, the order of checks) are a best guess, 75%
- **where:** a new link check communicator; the walk
- **verdict:** ruled by the wisher 2026-10-05 in intent; confirmed
