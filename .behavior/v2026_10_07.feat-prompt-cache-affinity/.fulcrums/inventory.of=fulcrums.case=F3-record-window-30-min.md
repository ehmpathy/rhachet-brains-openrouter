# F3 — a family record holds 30 min, slid by each ask, machine-wide on disk

- **fork**: (a) 30 min · (b) 10 min, openrouter's own sticky window · (c) 60 min or more
- **taken**: (a). a lane's re-run after a driver fix lands 5–30 min later; 10 min misses most.
  host cache ttls differ and none is published; a lapsed head costs one ask at the held host's
  rate, and F5 only holds a host whose warm estimate beats the cold head
- **rework**: clean — one constant
- **confidence**: 60% — hold time varies by host (`appendix/research.cache-ttl.v2026_10_07.json`:
  `inference-net/fp8` < 12 min, `digitalocean` 12–25 min, `ionstream` > 25 min). past a host's
  hold, one ask pays that host's rate cold (~1.6× the flash cold head), against ~4× saved on a hit.
  tune from `supply.cache` once shipped
- **where**: case=1, case=12
- **verdict**: retired — ruled by the wisher, 2026-10-07: no held-host record. only a 5-min warm window remains, for the flag (F4)
