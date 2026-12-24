# F8 — the report is `output.supply.cache`

- **fork**: (a) a `cache` group on the supply report · (b) fields on each `FloorAttempt` ·
  (c) metrics only
- **taken**: (a): `{ family, verdict: cold·held·lost·released·off, held, reason, tokens: { prompt,
  cached }, hit }`. metrics already carry `cache.get`, but no verdict or cause, and a consumer needs
  WHY a lane read 0. the supply report is where the walk is audited
- **rework**: clean — a shape no caller reads yet
- **confidence**: 80%
- **where**: case=8
- **verdict**: amended — the report slims to { family, tokens: { prompt, cached }, hit, warm, flagged }; no verdict or held host, since no hold exists
