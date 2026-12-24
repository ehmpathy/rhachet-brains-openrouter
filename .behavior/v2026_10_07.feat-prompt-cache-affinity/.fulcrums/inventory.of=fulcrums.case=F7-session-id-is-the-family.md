# F7 — every `affinity` ask sends `session_id` = the family key

- **fork**: (a) send it · (b) send none
- **taken**: (a). openrouter documents `session_id` as its sticky key. it serves `set` mode, and
  costs naught under `only: [one]`. it is a hash, never prompt text
- **rework**: clean — one field
- **confidence**: 70% — measured: a 4-host set stuck to one host with and without it, so its
  effect is unproven
- **where**: case=10
- **verdict**: stands — every ask sends `session_id` = the family key
