# F7 — no per-call deadline in scope

- **the fork:** latency bound only, as the wish asks · add a per-call deadline that, on expiry, counts as a failed hop and walks to the next host
- **taken at first:** latency bound only. a deadline is a new promise with its own design (streamed asks, a first-token clock, a stall clock), so it was deferred to its own route
- **evidence:** the measured 36–180s asks are not explained by any flash host's p99 (max 62.6s). live asks 2026-10-05 took 2.1–9.8s, with 190–290 output tokens for a two-number reply — hidden thought tokens. bhrain measured 2026-10-05 on flash: two attempts hung to the 180s jest timeout, the third passed (`rhachet-roles-bhrain` `howto.deflake-live-brain-tests.md` line 27). 180s exceeds every host's p99 that day. the slow asks are stalls; a deadline that walks on is the shape that cures a stall
- **rework:** clean — a deadline adds beside the bound; it changes no word this route adds
- **confidence:** ruled, then reversed
- **where:** the live guard in `1.vision.yield.md` § "the live guard"
- **verdict:** ruled out of scope by the wisher 2026-10-05; **superseded the same day by F17** — the live cancel-and-move joins this route. this row stands as the record of the reversal
