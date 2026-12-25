# F21 — live suites write the machine's real cache evidence

- **fork**: (a) live suites write to the one machine store, as a caller's asks do · (b) isolate the
  store per suite, so no test run moves a real `cache` ask · (c) clear every record a run wrote
- **taken**: (a). a live suite sends real asks to real hosts and records what they billed, so each
  record it writes is a true observation: a host it flags read no cache on warm asks. (b) needs a
  store-dir seam through the sdk and every suite; (c) erases true evidence. each synthetic value
  is written under a test-only model id (`test/cache-records-…`, `test/cache-observer-…`) that no
  real ask reads
- **blast radius**: a test that flags a host that does cache drops it from `cache` on that machine
  until its next read, or 7 days
- **rework**: clean — a store-dir override in `cacheOpenRouterOnDisk`, set by the live suites
- **confidence**: 80% — the sibling route caught the same question for json memory as a dream
  (`isolate-json-memory-in-live-suites`); one seam would serve both
- **where**: `genBrainAtom.cache.integration`, acceptance case24, `cacheOpenRouterOnDisk`
- **verdict**: —
