# inventory.of=fulcrums

axis: `case` — one occurrence per best-guessed fork, appended at the moment of the call.

| case | title | rework | status | confidence |
|---|---|---|---|---|
| [F1](./inventory.of=fulcrums.case=F1-syntax-latency-max-seconds.md) | syntax `latency=max{N}s`, seconds only | clean | open | 90% |
| [F2](./inventory.of=fulcrums.case=F2-gate-on-p99.md) | the bare latency bound gates on the 30-min p99 | clean | ruled by wisher 2026-10-05 — p99 | ruled |
| [F3](./inventory.of=fulcrums.case=F3-default-21s.md) | default latency bound: `latency.p90=max5s` (was 21s at p99) | clean | settled by director 2026-12-25 | ruled |
| [F4](./inventory.of=fulcrums.case=F4-whole-replace-kept.md) | a written filter segment still replaces the default whole | clean | open | 90% |
| [F5](./inventory.of=fulcrums.case=F5-listed-composite-unchanged.md) | the listed composite keeps its name and gains no latency twin | clean | open | 80% |
| [F6](./inventory.of=fulcrums.case=F6-latency-is-time-to-first-token.md) | `latency_last_30m` = time to first token, in ms | clean | verified by live probe 2026-10-05 | verified |
| [F7](./inventory.of=fulcrums.case=F7-no-per-call-deadline.md) | no per-call deadline in scope | clean | ruled, then superseded by F17 the same day | ruled |
| [F8](./inventory.of=fulcrums.case=F8-default-reaches-every-bare-slug.md) | the default reaches every slug with no filters — tiers and bare ids alike | clean | open | 85% |
| [F9](./inventory.of=fulcrums.case=F9-fail-closed-when-unreported.md) | fail closed when a host reports no figure | clean | ruled by wisher 2026-10-05 — fail closed | ruled |
| [F10](./inventory.of=fulcrums.case=F10-percentile-in-the-key.md) | the percentile sits in the key, one word per percentile, for latency and speed | clean | ruled by wisher 2026-10-05 | ruled |
| [F11](./inventory.of=fulcrums.case=F11-diagnose-slow-asks-without-a-stream.md) | each ask carries a time record and names its cause, read from the stream | clean | ruled by wisher 2026-10-05 | ruled |
| [F12](./inventory.of=fulcrums.case=F12-slow-threshold.md) | slow = observed totalMs > max(3 × expectedMs, expectedMs + 3s); expectedMs holds the read time | clean | open | 75% |
| [F13](./inventory.of=fulcrums.case=F13-speed-percentiles-estimated.md) | one sense of `pN`; speed takes the percentile key | clean | ruled 2026-10-05; its estimate source superseded by F24 | ruled |
| [F14](./inventory.of=fulcrums.case=F14-default-speed-p90-min25tps.md) | default `speed.p90=min25tps` on the estimate | clean | superseded by F24 | — |
| [F15](./inventory.of=fulcrums.case=F15-3h-history-deferred-to-dream.md) | a 3h history waits in the dream | clean | ruled by wisher 2026-10-05 | ruled |
| [F16](./inventory.of=fulcrums.case=F16-figure-source-labels.md) | every figure names its source: reported · estimated · observed | clean | ruled by wisher 2026-10-05 | ruled |
| [F17](./inventory.of=fulcrums.case=F17-live-layer-in-this-route.md) | the live cancel-and-move joins this route; every ask streams | dirty (ask path) | ruled by wisher 2026-10-05 | ruled |
| [F18](./inventory.of=fulcrums.case=F18-latent-clock.md) | the latent clock = the latency bound + input tokens ÷ 10k tok/s | clean | open | 75% |
| [F19](./inventory.of=fulcrums.case=F19-crawl-clock.md) | the crawl clock cancels under half the floor, after 2s, under 15%; a milder crawl is kept | clean | half the floor ruled 2026-10-06; window and mark open | 70% |
| [F20](./inventory.of=fulcrums.case=F20-stall-clock-15s.md) | the stall clock: no chunk for 15s | clean | open | 65% |
| [F21](./inventory.of=fulcrums.case=F21-cancel-memory-15min.md) | a per-process host record, half-life 15 min | clean | per process ruled 2026-10-06; constants open | 70% |
| [F22](./inventory.of=fulcrums.case=F22-fallback-caps.md) | one fallback per quality cancel; 429s ≥ 3 attempts, never counted; the bill is why | clean | ruled by wisher 2026-10-05; the < 3-host retry shape open | ruled · 70% |
| [F23](./inventory.of=fulcrums.case=F23-link-check-at-a-cancel.md) | a link check at a cancel names the layer: host · openrouter · caller's network | clean | ruled in intent 2026-10-05; mechanics open | 75% |
| [F24](./inventory.of=fulcrums.case=F24-speed-p90-reads-the-observed-record.md) | `speed.pN` reads our own calls, reported p50 below 10 calls; default `speed.p90=min50tps` | clean | delegated to the driver by director 2026-12-25; settled as taken | 60% |
| [F25](./inventory.of=fulcrums.case=F25-rank-by-expected-cost.md) | skip a host with ≥ 2 bad calls in 15 min; rank the rest by price × (1 + bad ÷ (bad + good + 2)) | clean | words-as-limits ruled 2026-10-06; the key open | 65% |
| [F26](./inventory.of=fulcrums.case=F26-slide-skips-a-dip.md) | a reported p50 slide ≥ 10% skips the host; reads cache 5 min | clean | open | 65% |
| [F27](./inventory.of=fulcrums.case=F27-no-canary.md) | no canary before a large send | clean | open | 85% |
| [F28](./inventory.of=fulcrums.case=F28-hedge-and-shared-record-deferred.md) | the first-token hedge and a cross-process record wait in the dreams | dirty to add now | open | 75% |
| [F29](./inventory.of=fulcrums.case=F29-uptime-word.md) | `uptime=min{N}pct` over 5 min and 30 min, default 98 | clean | cutoff and windows ruled 2026-10-06; syntax open | 75% |
| [F30](./inventory.of=fulcrums.case=F30-stall-folds-into-stalled.md) | the 15s no-chunk clock reports as `stalled`; one cap over every cancel | clean | open | 80% |
| [F31](./inventory.of=fulcrums.case=F31-throttle-retry-in-the-admitted-fallback.md) | the throttle retry runs in the admitted set's fallback walk too | clean | open | 70% |
| [F32](./inventory.of=fulcrums.case=F32-latent-clock-under-a-p90-default.md) | under the p90 default the latent clock fires at 5s plus read time | clean | open, flagged to the director | 70% |
| [F33](./inventory.of=fulcrums.case=F33-live-guard-on-floor-hops-only.md) | the live guard holds floor hops; a no-floor ask stays one bounded call | dirty | open, flagged to the director | 70% |
| [F34](./inventory.of=fulcrums.case=F34-attempt-asserts-project-tag-and-outcome.md) | walk asserts compare attempts by tag and outcome; observed figures have their own cases | clean | open | 80% |
| [F35](./inventory.of=fulcrums.case=F35-composition-root-wires-fetch-and-console.md) | the composition root wires the global fetch and console | clean | open | 80% |
| [F36](./inventory.of=fulcrums.case=F36-supply-test-names-errors-via-the-atom.md) | a supply test that names its error via the atom stays, for its own change | dirty | open | 85% |

29 cases: 14 ruled in whole or part, 1 verified, 1 superseded, 13 open. one dirty rework (F17); one
deferral judged dirty (F28).

**for the wisher's council:** none open on the latency default — Q13 (F3) settled by the director
2026-12-25 as `latency.p90=max5s`.

gaps: none — every call best-guessed in `1.vision.yield.md` has a row. F11 and F21 keep their first
filenames so their addresses hold; the row and the entry state the current call.
