# F32 — under `latency.p90=max5s`, the latent clock fires at 5s plus read time

- **the fork:** the latent clock reads the highest percentile the slug writes (now p90, 5s) · it
  reads only a p99 word, else some wider bound
- **taken:** the bound written, as before: the clock holds a call to the slug's own word (F18).
  the default now cancels a call with no first token by 5s + input tokens ÷ 10k tok/s
- **why, at the time:**
  - the director settled the word, not the clock; the clock already reads whichever bound is written,
    so no new rule was invented
  - a p90 bound and a clock at that bound agree on the slow end the caller named
- **the cost to weigh:** a host that passes `p90 ≤ 5s` may still start 10% of its calls later than
  5s. each such call is cancelled before its first token, which bills about a third of the prompt
  (`ref.openrouter-stream-cancel`, measured 2026-11-14), then resent to the next host. on a
  short prompt that is ≤ 10% of calls; a long prompt gains 5s per 50k tokens of read time, so it is
  cancelled far less
- **measured 2026-12-25, live read:** of the hosts the other default words keep, `p90 ≤ 5s` kept
  26 of 26 on deepseek flash and 10 of 10 on pro. their reported p90 ran 0.4–2.3s, p99 1.0–12.0s, so
  a 5s clock sits past the slow end of most; `together` (p99 ~12s) and `digitalocean` on pro (p99
  10.5s) are where it would fire most
- **rework:** clean — one line in `asStreamClocks` (read the p99 word only, or scale the bound)
- **confidence:** 70% — the figures say the clock fires rarely; no probe has counted the cancels
- **where:** `asStreamClocks.ts`, the default segment in `asSupplyFilters.ts`
- **verdict:** open — flagged to the director 2026-12-25
