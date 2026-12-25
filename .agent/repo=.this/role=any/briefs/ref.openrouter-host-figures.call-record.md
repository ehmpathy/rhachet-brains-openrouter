# ref.openrouter-host-figures.call-record

zoom of `ref.openrouter-host-figures._.md`.

## .what

two places carry figures about one call:

| source | how | holds | reliable? |
|---|---|---|---|
| the reply's own `usage` | last stream chunk (`usage: { include: true }`), or the non-stream body | `prompt_tokens`, `completion_tokens`, `completion_tokens_details.reasoning_tokens`, `cost` | ✅ always, inline |
| the call record | `GET /api/v1/generation?id={gen-id}` | `latency`, `generation_time`, `cancelled`, `finish_reason`, `provider_responses[]` (each hop: provider, latency, status), `native_tokens_reasoning`, `usage` cost | ⚠️ lags; 404 on some hosts |

## .measured 2026-10-05

- **think tokens need no extra call.** `usage.completion_tokens_details.reasoning_tokens` arrives
  in the reply itself. read it there.
- **the call record lags and sometimes never lands.** 404 for every wafer call and a long
  deepinfra call, even 45s after the ask; 200 for together and short deepinfra calls; 200 for all
  five hosts 90s after an aborted stream.
- ⇒ the record may enrich a log after the fact. never put it on the ask path.

## .see also

- `ref.openrouter-stream-cancel.md` — the record's `cancelled: true` and hop status `499`
