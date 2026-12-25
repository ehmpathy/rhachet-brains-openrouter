# F29 — `uptime=min{N}pct` reads both 5 min and 30 min; default 98

- **the fork:** a hidden check · a slug word. one window or both. the unit spelt `pct` or `%`
- **taken:** a slug word `uptime=min{N}pct`, in the default at 98. a host passes when both
  `uptime_last_5m` and `uptime_last_30m` are ≥ N
- **why, at the time:**
  - the wisher ruled the cutoff and both windows: "5min cutoff is important still because that'll
    vary over time and be our indicator of latest health; we should look at both 30m and 5m"
  - the wisher ruled the slug words are the hard limits, so the cutoff is a word a caller can see
    and override
  - `%` reads badly in a slug and a url; `pct` mirrors `tps`
  - on 2026-10-06 and 2026-10-12 it excluded 0 hosts the other words kept; its job is the outage
    the others cannot see (`fireworks` read 77% over the past day)
  - uptime excludes throttles; the record covers them (F25)
- **rework:** clean — one word in the parser and the default segment
- **confidence:** 75% — the syntax is a best guess; the cutoff and windows are ruled
- **where:** `asSupplyFilters.ts`, `asOpenRouterEndpoints.ts`, the default segment
- **verdict:** cutoff and windows ruled by the wisher 2026-10-06; syntax open
