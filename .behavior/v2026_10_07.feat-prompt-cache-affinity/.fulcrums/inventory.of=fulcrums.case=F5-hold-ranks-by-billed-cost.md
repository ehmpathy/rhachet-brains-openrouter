# F5 — the held host heads the walk only when its warm estimate ≤ the cold head's cold estimate

- **fork**: (a) a warm-vs-cold compare · (b) always hold · (c) blend each host's cache rate into
  every rank
- **taken**: (a). F20 (ruled, prior route) says `floor` ranks by input cost. a warm host IS the
  cheaper input when it holds the head, so (a) keeps that promise in billed terms. (b) can pay
  more than the floor. (c) prices caches no ask has warmed
- **the estimate**: the warm share is the last read on record; with no read yet (the family's
  second ask), it assumes the prior prompt is cached, bounded by this ask's input estimate. a
  family that diverges early is over-estimated once, then the read on record corrects it
- **rework**: clean — the compare lives in one transformer
- **confidence**: 75% — it re-reads a ruled fulcrum (F20) for one word; the wisher may want the
  hold unconditional
- **where**: case=1, case=6
- **verdict**: overruled — ruled by the wisher, 2026-10-07: "just pick the cheapest always". the rank stays input rate; no warm estimate, no hold
