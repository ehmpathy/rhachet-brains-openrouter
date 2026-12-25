# F18 — a fault of the cache-read records keeps the reply, and says so

- **fork**: (a) on a disk fault in the warm/count/flag records, return the served reply with
  `supply.cache.recorded: false` · (b) fail the ask loud, as any other fault
- **taken**: (a). the records run after the reply is served and billed. under (b) a full or
  read-only disk, or a stuck compare-and-set, costs the caller the answer it paid for, and a retry
  pays again. (a) keeps `rule.forbid.failhide`: only named faults are caught — the records'
  `CacheRecordsContendedError` and the fs codes `EACCES EPERM EROFS ENOSPC EDQUOT EBUSY EIO EMFILE
  ENFILE ENOENT` — every other error rethrows, and the fault is visible on the reply as
  `recorded: false`. (c) catch every error of the record step was weighed and not taken: an
  unnamed error there is a defect in this package, and a catch-all would hide it
- **rework**: clean — remove the catch in `setOneCacheReadObserved`, drop `recorded`
- **confidence**: 85% — a reviewer named this a product call; the cost of (b) is money, the cost
  of (a) is a reply that learned naught for `cache`
- **where**: `setOneCacheReadObserved.ts`, `isCacheRecordFault.ts`, `SupplyCacheReport.recorded`
- **verdict**: —
