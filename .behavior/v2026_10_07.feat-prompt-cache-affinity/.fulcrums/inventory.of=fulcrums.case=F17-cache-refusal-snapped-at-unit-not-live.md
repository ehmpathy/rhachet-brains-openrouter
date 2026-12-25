# F17 — the `cache` refusals are proven live; a flagged reply is snapped at the unit grain

- **fork**: (a) prove each `cache` refusal through the built package, on a model picked live for
  it, and snap a flagged reply at the unit grain · (b) prove a flagged reply live too · (c) snap
  every `cache` variant at the unit grain alone
- **taken**: (a).
  - step 1, no host lists a read below input: acceptance case24 picks, live, a cheap text model
    none of whose endpoints lists one. the catalog's model-level rate does not predict the
    endpoints, so each candidate's endpoints are read until one lists none; it cannot go stale
    the day a host adds a rate, since the walk picks another
  - step 2, every such host flagged: acceptance case26 picks a model with one or two cache-read
    hosts, plants a 2-minute flag on each through the internals, asks, and restores each host's
    prior record
  - a flagged *reply* needs a live host to read no cache on two warm asks of one family, which no
    slug can cause on demand; it is snapped where its inputs are fixed,
    `setOneCacheReadObserved.test` [case2]
- **rework**: clean — one acceptance case, the day a host can be made to miss on demand
- **confidence**: 85% — the flagged reply's shape is a pure function of the observer's inputs
- **where**: acceptance case24 and case26; `getAllQualifiedEndpoints.test.ts` (both steps);
  `setOneCacheReadObserved.test.ts` [case2], snapped
- **verdict**: —
