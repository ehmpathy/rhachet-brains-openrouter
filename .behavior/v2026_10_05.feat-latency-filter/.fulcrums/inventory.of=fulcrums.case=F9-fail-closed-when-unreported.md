# F9 — fail closed when no host reports latency

- **the fork:** fail closed — an unmeasured host never passes, so an all-unmeasured model refuses (case=6) · fail open — when no host of a model reports latency, skip the latency check and warn · split — closed for a written bound, open for the default (rejected by the wisher)
- **taken:** fail closed, by the wisher's rule. latency is a requirement: a host that publishes no latency is excluded under any latency bound, default or written. it is the rule `speed` holds today, and a promise the atom cannot check is not a promise kept. the refusal names the upstream cause and offers a ready slug, so the outage is one paste long
- **why not fail open:** a warn in a fleet log is read by no one; the caller would believe a bound held that never ran
- **cost:** with the bound on by default, one upstream rename refuses every bare tier at once (case=6) — a wider blast than `speed` alone has, since `speed` and `latency` share the risk. today 5 of 149 probed hosts read null, and each also reads null throughput, so `speed` already excludes them
- **rework:** clean — one branch in the check, plus the refusal line
- **confidence:** ruled
- **where:** `getAllQualifiedEndpoints.ts`
- **verdict:** ruled by the wisher 2026-10-05 — fail closed; the split option rejected
