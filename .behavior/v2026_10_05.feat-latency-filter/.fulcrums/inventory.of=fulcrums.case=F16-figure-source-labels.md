# F16 — every figure names its source: reported · estimated · observed

- **the fork:** unlabeled figures · `published` · `measured` · `expected` · `detected` · `derived` · `actual` · the trio reported · estimated · observed
- **taken:** the trio.
  - **reported** — openrouter publishes it (`latency_last_30m`, `throughput_last_30m`)
  - **estimated** — we compute it from reported figures (the slow-end speed, `expectedMs`)
  - **observed** — this call showed it (first token, speed, gaps, tokens, the link check)
  - the time record groups fields as `{ reported, estimated, observed }`; log lines, refusals, and funnel steps carry the label
  - "published" stays only in prose about what openrouter does
- **evidence:** on `phala`, reported p50 52, estimated p90 25, observed 16–22 tok/s on its slow calls. three figures, three questions; an unlabeled one is read as the wrong one
- **invariants:** an estimated figure is never shown unlabeled; a reported and an observed figure are never merged into one value
- **the term file:** `.agent/repo=.this/role=any/briefs/domain.terms/figure-source.md`
- **rework:** clean — labels on extant output; one grouped shape on the new record. the extant `speed>=50tps` step gains `(reported)`, a snapshot change
- **confidence:** ruled
- **where:** the record, the funnel step names, the refusals, the log lines
- **verdict:** ruled by the wisher 2026-10-05
