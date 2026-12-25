# F33 — the live guard holds floor hops; a no-floor ask stays one bounded whole-reply call

- **the fork:** stream every ask, the no-floor admitted set too (F17 reads "every ask streams") ·
  stream the floor walk alone, and keep main's 10 min whole-reply bound on the admitted set
- **taken:** the floor walk alone. every bare slug takes the default, which holds `floor`, so every
  tier ask is guarded; only a caller who writes filters with no `floor` opts out of the clocks
- **why, at the time:**
  - the admitted set lets openrouter pick a host inside `only`; a cancel before the first token
    names no host, so there is no one host to drop and re-send without — a re-send of the same set
    could land on the same host and bill the prompt twice
  - after the first token, chunks name the provider, so a later cancel could drop it; that is a
    second walk shape, beside the one main already has for a host fault that names no host
- **rework:** dirty — the admitted set's send becomes a stream, and its fault split learns a cancel
  that may or may not name its host
- **confidence:** 70% — F17 was ruled with "every ask"; the ruling predates the admitted set's own
  walk (v0.2.0)
- **where:** `getOneAdmittedSetCompletion.ts`, `getOneCompletionFromEndpoints.ts`
- **verdict:** open — flagged to the director 2026-12-25
