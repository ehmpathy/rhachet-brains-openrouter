# F4 — cache-none after 2 warm misses within 5 min, no hit on record; held 7 days

- **fork**: (a) 2 misses · (b) 1 miss · (c) a hit-rate threshold over N asks · (d) trust the
  catalog's `supports_implicit_caching`
- **taken**: (a). `relace` read 0 on 2 of 2 warm flash asks, but hit on kimi's 3rd ask: 1 miss
  over-reacts to an eviction. (d) is refuted — the flag reads `false` on hosts that hit 7 of 7.
  7 days mirrors the prose-on-json skip
- **rework**: clean — two constants and one transformer
- **confidence**: 65% — two samples is thin; a mark is an order, never an exclusion, so a wrong
  mark costs one host's place, never an answer
- **where**: case=3
- **verdict**: amended — ruled by the wisher, 2026-10-07: "in which case we would flag it". a host with 2 warm misses within 5 min is flagged for 7 days; the flag gates only the `cache` promise, never the default walk ("we dont require cache capacity")
