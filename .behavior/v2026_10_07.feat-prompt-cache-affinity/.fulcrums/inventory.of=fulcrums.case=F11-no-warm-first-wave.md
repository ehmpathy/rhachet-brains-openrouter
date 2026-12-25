# F11 — no lock and no warm-first wave here

- **fork**: (a) none in this package · (b) a per-family lock that holds asks until the first
  replies
- **taken**: (a). a lock serializes a fleet its caller chose to fan out, and adds a wait the wish
  forbids. a warm-first wave is the caller's choice; caught as a dream for bhrain
- **rework**: clean — a later add
- **confidence**: 80%
- **where**: case=9
- **verdict**: ruled — ruled by the wisher, 2026-10-07: "rapid warm then use. thats the usecase". the caller warms one ask, then fans out; measured 8 of 8 hits on 4 caching hosts (`research.cache-fanout`). no lock here
