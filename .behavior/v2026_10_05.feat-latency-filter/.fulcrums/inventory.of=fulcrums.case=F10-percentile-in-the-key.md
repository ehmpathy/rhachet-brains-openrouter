# F10 — the percentile sits in the key

- **the fork:** `latency.p90=max10s` (percentile qualifies the key; bound word in the value, as `speed=min50tps`) · `latency=max30s-p99` (percentile as a value suffix) · `latency.p90.max=10s` and `latency.max=21s` (dot-max form)
- **taken:** percentile in the key, by the wisher's rule:
  - `latency=max21s` — the bare key reads p99, the default's sense (F2)
  - `latency.p50=max2s` · `latency.p75=max5s` · `latency.p90=max10s` · `latency.p99=max21s` — the closed set is what openrouter publishes: p50, p75, p90, p99
  - several latency words, one per percentile: `latency.p50=max2s&latency.p99=max21s` is valid, and a host must meet every one
  - the same percentile twice is refused. the bare key IS p99, so `latency=max21s&latency.p99=max30s` is p99 written twice
  - an unknown percentile (`latency.p95=max5s`) is refused at parse; the error names the valid set p50 · p75 · p90 · p99
  - the funnel holds one step per word, each named: `latency.p50<=2s`, `latency.p99<=21s`
  - the refusal names the percentile whose step emptied the set: "no host meets latency.p90 ≤ 10s; fastest past the prior steps: X at p90 …; fix: latency.p90=max…"
  - the parsed shape is a per-percentile map of bounds; the exact type is the blueprint's
- **why not the suffix:** `max30s-p99` is the first two-part value in the grammar, and `-` reads as a range or a minus
- **why not the dot-max form:** the wisher keeps the word aligned with `speed`'s value form; one form per sense
- **speed holds the same rules:** `speed=min50tps` — the bare key reads p50; `speed.p50` ≡ bare; `speed.p75` · `speed.p90` · `speed.p99` read an estimated figure (F13). one word per percentile; `speed.min=` stays; no `speed.pN.min=`; a max-shaped speed percentile and `speed.p95` are refused (case=4)
- **rework:** clean — parse rows in `asSupplyFilters.ts`; one field per percentile in the cast; one check per word
- **confidence:** ruled
- **where:** `asSupplyFilters.ts`, `asOpenRouterEndpoints.ts`, `getAllQualifiedEndpoints.ts`
- **verdict:** ruled by the wisher 2026-10-05 — percentile in the key, several words one per percentile, no dot-max form
