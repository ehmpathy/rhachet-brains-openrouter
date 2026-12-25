# define.ask-cost-is-input-bound

## .what

for this package's consumers, **input tokens are the bulk of the bill.** agentic asks routinely
carry ~500k input tokens and return a few thousand. judge every cost question — a fallback, a
cancel, a retry, a host pick — by what it does to **input** cost first.

## .why

an agentic loop resends its whole context on every turn: the transcript, the files, the tool
output. the reply is short by comparison. so a lever that cuts output tokens cuts little, and a
lever that resends the prompt costs a lot.

| ask shape | input | output | input share of cost |
|---|---|---|---|
| agentic turn (typical consumer) | ~500k | ~2k | dominant, at any listed price ratio |
| chat | ~1k | ~500 | output can dominate |

⇒ never reason about cost from a chat-shaped example. it inverts the answer.

## .what each event costs, input-first

| event | input charged | output charged | net cost of the event |
|---|---|---|---|
| 429 throttle, then a fallback | 0 on the throttle | 0 on the throttle | ✅ free — openrouter charges no failed request |
| cancel after the first token, then a fallback | **full prompt on the cancelled host** | tokens before the abort + a short overshoot | 🔴 ≈ one extra prompt |
| cancel before the first token (latent), then a fallback | 🟡 unverified — likely full if the host finished prefill | 0 | 🔴 up to one extra prompt |
| a host that ignores the abort | full prompt | the whole reply | 🔴 a full extra ask |
| a retry on the same host | full prompt again — cache may discount it on hosts with implicit cache | — | 🟡 less on a cache hit |
| a fallback to another host | full prompt again — **no cache carries across hosts** | — | 🔴 one extra prompt |

⇒ an output-side cut (an early abort) is real but small. **the cost of a cancel is the prompt it
throws away.** on a 500k-token ask that is the whole bill, again.

## .what this decides

- **429: ≥ 3 attempts.** throttles cost naught, so a generous fallback is free.
- **latent / crawl / stall: exactly 1 fallback.** each fallback re-sends the full prompt; one
  extra prompt is the price of one outage avoided, two would triple the bill.
- **cancel early or not at all.** a cancel cuts output; the prompt is already spent. a cancel
  pays only when the next host is likely to finish fast.
- **host affinity matters for agentic loops.** a host with implicit cache (`supports_implicit_caching`
  on the endpoint row; its `input_cache_read` price below its `prompt` price) discounts a resent
  prefix. a pick by list price alone, or a fallback, breaks that affinity.

## .measured 2026-10-05

- wafer, aborted after the first ~109 output tokens: `total_cost` = 15 prompt × $0.075/M + 109
  output × $1.20/M, exact. the prompt was charged in full; the output stopped at the abort.
- a 22.5k-token prompt aborted 150ms in, before any token: openrouter wrote no generation id, so
  no per-call record exists. the account credit delta was polluted by concurrent usage. ⇒
  **whether a pre-first-token abort charges the prompt stays unverified.** re-probe on a quiet key.

## .see also

- `ref.openrouter-stream-cancel.md` — which hosts honor an abort, and the per-host table
- `ref.openrouter-host-figures.call-record.md` — where a call's charged tokens are read
