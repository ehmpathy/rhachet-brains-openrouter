# F20 — the branch is rebased onto main before the pr, never merged from it

- **fork**: (a) rebase this branch onto `origin/main` (v0.2.0: #27 host-fault walk, #25 effort and
  sort), and lay the cache affinity onto main's supply · (b) merge `origin/main` into the branch ·
  (c) open the pr on the old base and leave the conflict to the wisher
- **taken**: (a). pr #42 reads `CONFLICTING`, so it can neither run ci on its merge ref nor land.
  (b) puts a merge commit on a branch the director said must not merge; (a) keeps that word
  literal. (c) hands the wisher a rework this drive can do
- **how**: main's design wins where the two meet — its host-fault walk, its sort, its effort. the
  affinity rides on top: `session_id` on every ask, the `cache` word and its two checks, the
  observer after each served reply. each suite re-runs after the rebase
- **rework**: dirty — a conflict resolved wrong ripples into every supply path. bounded by the full
  unit, integration, and acceptance run after the rebase, and by the last review round, which reads
  the rebased diff
- **confidence**: 80% — the conflict set is large; the tests are the evidence
- **where**: `src/domain.operations/supply/*`, `readme.md`, the acceptance snapshot
- **verdict**: —
