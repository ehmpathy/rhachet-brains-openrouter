# F16 — a short ask never counts a miss toward the flag

- **fork**: (a) count a warm miss only when the ask billed ≥ 1,024 prompt tokens · (b) count
  every warm miss, as F4 reads on its face
- **taken**: (a), at execution. hosts cache only past a minimum prefix, and a short ask that reads
  no cache proves naught about the host. under (b), two quick "say hi" asks on one host — a probe,
  a smoke test, a tiny tool turn — flag a host that caches long heads, and `cache` skips it for
  7 days on that machine
- **rework**: clean — one constant (`CACHE_MISS_PROMPT_TOKENS_MIN`) in `setOneCacheReadObserved.ts`
- **confidence**: 80% — 1,024 is the common provider minimum, not one measured per host. a host
  whose minimum is higher would still count a miss on a head between the two
- **where**: `src/domain.operations/supply/setOneCacheReadObserved.ts`; clamped by its unit test
  `[case2] [t2]`
- **verdict**: —
