# F1 — syntax `latency=max{N}s`, seconds only

- **the fork:** `latency=max5s` (issue's example, mirrors `speed=min50tps`) · `latency=5s` (bare value, direction implied) · `ttft=max5s` (names the measure) · units `s` and `ms` both
- **taken:** `latency=max{N}s`, decimals allowed, seconds only. the direction sits in the value, as `min` does for speed; one unit means one parse path and no `5ms`-vs-`5s` slip. the percentile form of the key (`latency.p90=max10s`) and the absence of a dot-max form (`latency.max=`) are F10's, ruled by the wisher
- **rework:** clean — a parse table row and a readme line
- **confidence:** 90%. low part: `ttft` is the more exact name, but openrouter's own field and the wish both say latency
- **where:** `asSupplyFilters.ts` (`FILTER_KEYS`, `VALID_WORDS`, the reduce)
- **verdict:** —
