# F9 — `affinity` without `floor` = `session_id` only

- **fork**: (a) `session_id` only · (b) also drop cache-none hosts from `only:` while others remain
- **taken**: (a). our walk does not order a set, and `provider.order` turns openrouter's
  stickiness off. (b) narrows a set by a memory the caller never wrote
- **rework**: clean — one filter step
- **confidence**: 70%
- **where**: case=10
- **verdict**: stands — set mode sends `session_id` only; `cache` filters the set like any promise
