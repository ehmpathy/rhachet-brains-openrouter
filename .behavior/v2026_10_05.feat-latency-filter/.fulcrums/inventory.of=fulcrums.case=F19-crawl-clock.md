# F19 — the crawl clock: half the floor, a 2s probe window, the 15% mark

- **the fork:** floor = the slug's speed floor · half of it; window 1s · 2s · 5s; cancel at any
  length · only early; cancel any crawl · only a crawl that cannot finish
- **taken:**
  - cancel floor = **half** the slug's slowest speed floor (default: 25 tok/s, half of
    `speed.p90=min50tps`)
  - after a probe window of 2s of output, observed speed under that floor → cancel
  - only while output is under 15% of the expected length — `max_tokens`, else 2,000 tokens
  - a crawl above half the floor is **kept**: it serves, and the host record marks it bad (F21)
  - speed counts characters ÷ 4 — a chunk carries ~2.3 tokens (R3)
- **why, at the time:** cost is input-bound; a cancel after the first token re-sends the whole
  prompt, so a mild crawl that will finish costs less kept than cancelled. the wisher: "half is
  good"
- **evidence:** `phala` at an observed 16.3 tok/s billed 33 tokens over 2s (case=10). crawls show as
  pauses of 3–22s between bursts; the stall clock (F20) and the record catch the long ones
- **rework:** clean — three constants
- **confidence:** 70% — half the floor ruled; 2s and 15% are guesses
- **where:** the clock module
- **verdict:** half the floor ruled by the wisher 2026-10-06
