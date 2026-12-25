# F20 — the stall clock: 15s with no chunk

- **the fork:** 10s · 15s · 30s · a multiple of the observed gap so far
- **taken:** no chunk for 15s after the first token → cancel. keepalive comment lines are not chunks. the clock runs under every slug, bound word or not
- **why:** a healthy stream's widest gap in the probes sat well under 15s (case=11 keeps a 4.3s gap); 15s is long enough not to cut a long think mid-reply and short enough to beat a 180s test timeout
- **open:** R4 — keepalive cadence; whether a reason-token phase sends chunks
- **rework:** clean — one constant
- **confidence:** 65%
- **where:** the clock module
- **verdict:** —
