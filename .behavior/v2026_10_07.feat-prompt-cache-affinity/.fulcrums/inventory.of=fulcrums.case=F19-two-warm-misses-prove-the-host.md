# F19 — two warm misses of 1,024+ prompt tokens prove a host reads none for any ask

- **fork**: (a) flag by `(model, tag)`: two warm misses and no read in 5 min flag the host for
  every ask on this machine · (b) flag by `(model, tag, family)`: a miss proves only that family
  · (c) no flag; `cache` admits each host that lists a read rate
- **taken**: (a). a miss is a property of the ask and the host together — a host may cache only
  marked prefixes, or only past a size — and (a) assumes the host is the cause. (b) never learns
  across families, so a fan of fresh heads pays a miss on every family before it steps. (c) leaves
  case=5 unsolved
- **blast radius**: a host that caches some asks and not others drops out of `cache` for every
  caller on the machine, up to 7 days. bounded three ways: only warm misses count (sent after a
  serve of the same head), only asks of 1,024+ prompt tokens count (F16), and **one read clears
  the flag** at once
- **rework**: clean — the flag key gains `family` in `sdkOpenRouterEndpoints`; no caller changes
- **confidence**: 70% — no host was measured to cache by marker alone; the review-by is the first
  `supply.cache` report of a flagged host that then reads
- **where**: `setCacheReadRecorded.ts`, `isCacheReadCountsFlagged.ts`, `sdkOpenRouterEndpoints.ts`
- **verdict**: —
