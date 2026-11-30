# F41 — the json quarantine: one strike, 7 days, named "quarantine" in the docs

- **ask:** commander, #25 review: "what if it's a transient defect? when will we retry next?
  what's the ttl on the host quarantine? should we call it a quarantine? which ones are permabans
  vs tempobans?"
- **as built:** under `floor`, one prose or 0-char reply to a json ask marks that (model, host)
  pair for 7 days on this machine (`setHostFaultNoted`, `setJsonIgnoredTag`). json asks skip it;
  non-json asks still use it. a repeat restarts the 7 days. no earlier retry. no fault is
  permanent; every other fault is forgotten when the ask ends (a 404 only drops the cached
  endpoint list)
- **fork:** keep one strike at 7 days · shorten the ttl (e.g. 24h) · require two strikes before
  a quarantine
- **taken:** keep the code; name it "quarantine" in the readme, with a table of what each fault
  remembers. the code keeps `json-ignored`
- **why at the time:** a model has many hosts, so a false quarantine costs one host out of many.
  the risk is a model where every json host is quarantined: json asks then refuse with
  `ConstraintError` until the 7 days pass
- **rework:** clean. the ttl is one literal (`expiration: { days: 7 }`); a strike count is one
  counter beside the tag. a code rename `json-ignored` → `quarantined` touches the cache proof
  table, the sdk method, and two error strings with their snaps
- **confidence 70%, why not higher:** a transient empty reply quarantines a host for a week, and
  no measurement says how often host faults are transient
- **where:** `setHostFaultNoted.ts`, `sdkOpenRouterEndpoints.ts`, `getAllQualifiedEndpoints.ts`,
  `readme.md` § host faults
- **verdict:** ruled by the commander, 2026-11-30 — keep: "7days is fine"
