# ref.openrouter-stream-cancel

> host F and host X = openrouter hosts whose names this repo's identity clamp forbids, since each is also an ancestor provider's name. the real names are in openrouter's docs and the route appendix cited here.

## .what

to cancel an ask, stream it (`stream: true`) and abort the connection (`AbortController`). for a
host that honors the abort, openrouter stops the generation and bills only the tokens produced
before it. a non-stream ask cannot be cancelled: the host finishes and bills the full reply.

## .the docs vs the measure

openrouter's stream docs (https://openrouter.ai/docs/api_reference/streaming) list cancel support
by provider:

- **supported:** OpenAI, Azure, Anthropic, host F, Mancer, Recursal, AnyScale, Lepton, OctoAI,
  Novita, DeepInfra, Together, Cohere, Hyperbolic, Infermatic, Avian, host X, Cloudflare, SFCompute,
  Nineteen, Liquid, Friendli, Chutes, DeepSeek
- **not supported:** AWS Bedrock, Groq, Modal, Google, Google AI Studio, Minimax, HuggingFace,
  Replicate, Perplexity, Mistral, AI21, Featherless, Lynn, Lambda, Reflection, SambaNova,
  Inflection, ZeroOneAI, AionLabs, Alibaba, Nebius, Kluster, Targon, InferenceNet

🟡 the list is stale: it names defunct providers and omits many of today's tier hosts (wafer,
phala, relace, baseten, streamlake, atlas-cloud, decart, makora, baidu, gmicloud, siliconflow,
venice, parasail, nextbit, digitalocean). the endpoints api has **no per-endpoint cancel field**;
the model page shows a "stream cancellation" row in the ui only.

**measured 2026-10-05**, deepseek-v4.1-flash: a 600-word ask (max 1500 tokens), aborted after 30
chunks, call record read 90s later:

| host | on the docs list | aborted at | billed completion tokens | record |
|---|---|---|---|---|
| wafer | absent | 1.4s | 109 | `cancelled: true`, hop status 499 |
| together | supported | 0.5s | 120 | `cancelled: true`, 499 |
| deepinfra/fp8 | supported | 1.1s | 94 | `cancelled: true`, 499 |
| phala | absent | 3.0s | 112 | `cancelled: true`, 499 |
| host F | supported | 1.0s | 33 | `cancelled: true`, 499 |

⇒ all five stopped near the abort and billed ~30–120 tokens, not the ~800+ the full story would
cost. two of them (wafer, phala) are absent from the docs list and honored it anyway.

## .what still bills

- the tokens produced before the abort, plus a short overshoot while the host notices — an
  industry write-up measured ~180 tokens after a user abort
  (https://tianpan.co/blog/2026/06/03/the-streaming-abort-signal-your-frontend-sent-that-your-provider-billed-for-the-unsent-tokens-anyway)
- the prompt, in full — and for agentic asks the prompt IS the bill
  (`define.ask-cost-is-input-bound.md`). an abort before the first token bills **part** of it —
  see below
- on a host that ignores the abort: the whole reply

## .an abort before the first token — measured 2026-11-14

deepseek-v4.1-flash on deepinfra/fp8 ($0.14/M), a ~561k-token prompt aborted at 1s, before any
chunk; the key's `total_usage` read every 60s (`appendix/research.abort-bill-probe.v2026_11_14.jsonl`
in the latency route):

| window (8 min) | asks | usage delta | a full prompt bill would add |
|---|---|---|---|
| control | 0 | $0.023 | — |
| one abort | 1 | $0.045 | $0.079 |
| burst, unique prompts | 4 | $0.134 | $0.314 |

- each abort billed ~$0.02–0.03 above the control — about a third of the prompt, never the whole
- the charge lands 3–5 min late: two 3-min windows after an abort read $0.00
- openrouter sends no headers until the host answers, so an abort this early gets no generation id
  and no call record; only the key meter sees it
- 🟡 other traffic shares the key and drifts its meter $0.02–0.10 per 10 min, so the fraction is
  an estimate, n=5 aborts. re-probe on a quiet key before a design leans on the exact share
- ⇒ an early abort is cheap; a late abort is not. a host that has read the whole prompt (any abort
  after its first token) bills the whole prompt

## .what never bills

- a 429 throttle — openrouter does not charge for a failed request. a throttle fallback is free;
  a cancel fallback is not. this asymmetry sets the attempt caps (429: ≥ 3 · latent/crawl/stall:
  1 fallback).

## .stream signals

- openrouter sends SSE comment lines (`: OPENROUTER` + a status word) while it waits on a host.
  per the SSE spec they may be ignored; the openai sdk drops them. a raw SSE read sees them — a
  link that delivers keepalives is alive even when the host is silent. cadence: sparse and
  irregular — measured 2026-10-06 on a 228k-token prompt, the first keepalive came at 0.6–0.9s on
  deepinfra, 10.4s on wafer, and never on together. ⇒ a keepalive proves the link is alive; its
  absence proves naught.
- a long prompt delays the first token by its read time: 228k tokens took ~2.5s (together), ~4.8s
  (deepinfra/fp8), ~10s (wafer) — ~23k to ~90k tokens/s. a first-token clock must grow with the
  prompt.
- a mid-stream failure arrives as an error event with `finish_reason: "error"` under HTTP 200
  (headers already sent).

## .when to re-probe

before you trust cancel on a host this table does not name, and whenever a tier re-aims to a new
host. the probe: stream a long ask with `provider.only: [tag]`, abort after ~30 chunks, read the
call record after ≥ 90s, check `cancelled` and the billed completion tokens.
