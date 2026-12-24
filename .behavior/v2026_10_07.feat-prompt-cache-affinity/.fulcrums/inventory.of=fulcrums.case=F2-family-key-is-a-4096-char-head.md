# F2 — family key = hash(model, first 4,096 chars of the messages as sent)

- **fork**: (a) a fixed-length head · (b) the whole system message · (c) a caller-supplied key ·
  (d) openrouter's default (first system + first non-system message)
- **taken**: (a). rhachet's ask shape has no slot for a caller key (c). bhrain sends an empty
  system message, so (b) keys every review alike. (d) splits a lane's rounds only if the first user
  message changes — it does, at the first changed file. 4,096 chars ≈ 1k tokens: near a typical
  minimum cacheable block, and inside any head worth a hold
- **rework**: clean — one constant; the key is internal
- **confidence**: 65% — too short merges heads that diverge early; too long splits rounds that
  share a long head. bhrain sibling lanes share ~2.5–3.5k chars of preamble, under 4,096, so they
  stay apart, as they should: their shared block is too small to pay a hold
- **where**: vision § the contract; case=1
- **verdict**: stands — the family key now drives `session_id` and the warm-miss check behind the `cache` flag (F4)
