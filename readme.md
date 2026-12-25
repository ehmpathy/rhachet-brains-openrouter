# rhachet-brains-openrouter

rhachet brain.atom adapter for [openrouter](https://openrouter.ai): any model openrouter serves,
with supply filters in the slug.

```ts
genBrainAtom({ slug: 'openrouter/deepseek/flash/floor&speed=min50tps&privacy=full' });
//                    └ which model ────────┘ └ which hosts may serve it ────────┘
```

openrouter serves each model from many hosts, at many prices. the slug names the model; its
filters name which hosts may serve it. the atom asks only those hosts, and refuses an answer from
any other.

## install

```sh
npm install rhachet-brains-openrouter
```

## setup — account to first call

### 1. make an account

sign up at https://openrouter.ai.

### 2. provision the wallet

add credits at https://openrouter.ai/settings/credits. leave auto
top-up **off**, so a runaway loop stops at the balance.

### 3. mint a key

mint one key per use at https://openrouter.ai/settings/keys (`rhachet-dev`, `rhachet-ci`). give
each a **credit limit** (e.g. $5) and a weekly reset. openrouter shows the key once: copy it now.

### 4. store it in keyrack

declare it in `.agent/keyrack.yml`, then fill it. keyrack prompts for the value, so it never
lands in a file or your shell history:

```yaml
env.prod:
  - OPENROUTER_API_KEY
```

```sh
rhx keyrack fill --owner ehmpath --env prod --key OPENROUTER_API_KEY
```

### 5. confirm it works — one command

```sh
rhx keyrack unlock --owner ehmpath --env prod
```

```sh
node -e "
const { genContextBrainSupplier } = require('rhachet');
const { genBrainAtom } = require('rhachet-brains-openrouter');
const { z } = require('zod');
const context = genContextBrainSupplier('openrouter', { creds: { keyrack: { owner: 'ehmpath', env: 'prod' } } });
genBrainAtom({ slug: 'openrouter/deepseek/flash' })
  .ask({ role: { briefs: [] }, prompt: 'reply with the word ok', schema: { output: z.string() } }, context)
  .then(({ output, metrics }) => console.log('✔ openrouter answered', { output, cost: metrics.cost.cash.total }));
"
```

```
✔ openrouter answered { output: 'ok', cost: 'USD 0.000004' }
```

## usage

### 1. context discovery — preferred

rhachet registers every atom of each `rhachet-brains-*` dependency in your `package.json`:

```ts
import { genContextBrain } from 'rhachet';
import { z } from 'zod';

const { brain } = await genContextBrain({
  choice: { atom: 'openrouter/deepseek/flash' },
  creds: { keyrack: { owner: 'ehmpath', env: 'prod' } },
});

const { output, metrics } = await brain.choice.ask({
  role: { briefs: [] },
  prompt: 'explain this code',
  schema: { output: z.string() },
});
```

### 2. context specification

no `package.json` to scan (a sandbox, say)? register the atoms yourself:

```ts
import { genContextBrain } from 'rhachet';
import { getBrainAtomsByOpenRouter } from 'rhachet-brains-openrouter';

const { brain } = genContextBrain({
  brains: { atoms: getBrainAtomsByOpenRouter() },
  choice: { atom: 'openrouter/deepseek/flash' },
  creds: { keyrack: { owner: 'ehmpath', env: 'prod' } },
});
```

### 3. direct access

for a slug rhachet does not list — any openrouter id, or your own filters:

```ts
import { genContextBrainSupplier } from 'rhachet';
import { genBrainAtom, type BrainSuppliesOpenRouter } from 'rhachet-brains-openrouter';
import { z } from 'zod';

const context = genContextBrainSupplier<'openrouter', BrainSuppliesOpenRouter>('openrouter', {
  creds: { keyrack: { owner: 'ehmpath', env: 'prod' } },
});

const { output, metrics } = await genBrainAtom({ slug: 'openrouter/z-ai/glm-5.3/region=usa' }).ask(
  { role: { briefs: [] }, prompt: 'explain this code', schema: { output: z.string() } },
  context,
);
```

## slugs

```
openrouter/{author}/{tier}[/{filters}]     a tier     openrouter/deepseek/flash/region=usa
openrouter/{author}/{model}[/{filters}]    any id     openrouter/z-ai/glm-5.3/privacy=full
```

- no filters → the default: `floor&speed=min50tps&privacy=full`
- any filter → your filters replace the default whole; they never merge
- `sort` alone → keeps the default, plus the sort

### tiers

a tier follows a model line. at ask time the atom picks the line's newest model not dated for
withdrawal, and holds the pick 7 days on this machine. a new version needs no release.

| slug | line | tier |
| --- | --- | --- |
| `openrouter/deepseek/pro` | `deepseek/deepseek-v{version}-pro` | frontier |
| `openrouter/deepseek/flash` | `deepseek/deepseek-v{version}-flash` | cheapfast |
| `openrouter/moonshotai/pro` | `moonshotai/kimi-k{version}` | frontier |
| `openrouter/z-ai/pro` | `z-ai/glm-{version}` | frontier |
| `openrouter/z-ai/flash` | `z-ai/glm-{version}-flash` | cheapfast |

- a pick dated for withdrawal → dropped at once; the next newest is picked
- a line with no live model → `ConstraintError`, before any call
- the tier is in the name, so a cheapfast caller never drifts onto a frontier rate
- `spec` rates are a tier estimate (frontier $3 / $15 per 1M, cheapfast $0.30 / $2.00); ci holds
  each at or above the pick's cheapest live rate
- `spec` context is the pick's window rounded down to a grain (1M, 250K, 200K); ci checks it

### any openrouter id

name an id to hold one exact model (an eval, a snapshot suite):

```ts
genBrainAtom({ slug: 'openrouter/deepseek/deepseek-v4.1-flash' });
```

the id is checked against openrouter's catalog before any spend:

```
✋ ConstraintError: openrouter lists no model 'z-ai/glm-5.3-flahs'. no call was sent.

did you mean one of these?
  - openrouter/z-ai/glm-5.3-flash/floor
  ...
see every id: https://openrouter.ai/models
```

a withdrawn id fails with its withdrawal date and the nearest live ids. every id shares one
placeholder `spec` ($3 / $15 per 1M, 1M context).

### which names rhachet can choose

`genContextBrain` matches a `choice` by exact name. listed: the five tiers,
`openrouter/deepseek/flash/floor&speed=min50tps&privacy=full`, and
`openrouter/deepseek/flash/floor&speed=min50tps&privacy=full&sort=throughput`. any other slug →
`genBrainAtom({ slug })`.

## supply filters

join words with `&`, any order, each key once.

| word | promise |
| --- | --- |
| `floor` | try qualified hosts one at a time, in `sort` order (cheapest input rate first by default); a host fault steps to the next |
| `speed=min50tps` · `speed.min=50tps` | p50 ≥ 50 tok/s over the last 30 min; unmeasured hosts excluded |
| `precision=fp8` | that quantization only (`int4` `int8` `fp4` `fp6` `fp8` `fp16` `bf16` `fp32`) |
| `privacy=full` | openrouter's zero-data-retention hosts only (`zdr: true`, `data_collection: deny`) |
| `region=usa` | hosts whose tag names a usa region (`{provider}/us`, `{provider}/us-east`) |
| `price.max=0.5usd/M` | never billed above this rate, input and output alike (`max_price`) |
| `sort=price` · `sort=throughput` · `sort=latency` | the order qualified hosts are tried in (`provider.sort`) |
| `cache` | hosts that list a cache read below their input rate, and that this machine has not flagged (below) |

always: your schema and tools are honored (`require_parameters: true`), and a json ask goes only
to hosts that declare `structured_outputs` and are not quarantined (see host faults).

### floor × sort

filters pick the qualified hosts. `sort` only orders them; it never admits a host a filter drops.

| slug | tried first |
| --- | --- |
| `floor&speed=min50tps` | the cheapest host at ≥ 50 tok/s |
| `floor&speed=min50tps&sort=price` | same |
| `floor&speed=min50tps&sort=throughput` | the fastest host, at any price (price breaks ties) |
| `floor&sort=latency` | refused: no per-host latency figure to walk by |
| `privacy=full&sort=throughput` (no floor) | openrouter orders the qualified hosts, fallbacks bounded by `only` |

`sort=throughput` ignores price: on `deepseek/flash` the qualified hosts span ~25× in rate. for
"fast enough, then cheapest", use `floor&speed=min{N}tps` with no sort. to cap the bill, add
`price.max`.

### asks that share a prompt prefix land on one host

split a job into partitions that share a long prompt prefix, send one ask to warm it, then fire the
rest at once. every ask of one **family** — one model, the same tools and response schema, the same
first 4,096 chars of messages — meets the same rank, so the fan lands where the warm-up cached.

- the rank is a pure function of the endpoint list, never its order; a tie past `sort` breaks by
  tag. a throttled ask steps to the same next host as its throttled siblings
- every ask sends `session_id` = the family key, openrouter's sticky key, so a slug without
  `floor` asks openrouter to stick the family too; that stickiness is openrouter's to grant. the
  key is an hmac keyed by your api key, never prompt text. a new api key names every family anew
- partitions that share less than 4,096 chars are one family each, so each warms its own head. put
  the long shared part first
- the default lands on the cheapest host, which may not cache. write `cache` to ask for one that does

```ts
genBrainAtom({ slug: 'openrouter/deepseek/flash' }); // the cheapest host, one per family
genBrainAtom({ slug: 'openrouter/z-ai/glm-5.3-flash/floor&cache' }); // the cheapest host that caches
```

a fan fired with no warm-up reads the cache partially: the asks race the first write. warm first.

### enforced vs attested

- **enforced** — every call names its accepted hosts (`only: [...]`); no hop or fallback leaves
  that list, and an answer from any other host is withheld
- **attested** — `privacy`, `precision`, and `region` are each host's own claim, screened by
  openrouter

## host faults

| fault | `floor` | no `floor` | remembered |
| --- | --- | --- | --- |
| 429 `throttled` | next host | drop host, re-send | no |
| 404 `refused` | next host | drop host, re-send | endpoint list re-read next ask |
| 502 / 503 / 504, or a 400 marked as the host's — `failed` | next host | drop host, re-send | no |
| body cut mid-json — `body-cut` | next host | `HostFaultError` | no |
| no whole reply inside 10 min — `stalled` | next host; walk stops after two | `HostFaultError` | no |
| json ask answered in prose (`prose`) or 0 chars (`empty`) | next host | `MalfunctionError`, names `floor` | **quarantine**, 7 days (floor only) |
| openrouter's own 429 (account limit) or 404 (withdrawn model) | next host (one host per send) | rethrow | no |
| bare 500, or a caller's 400 | rethrow | rethrow | no |
| reply cut at the output limit | never steps: the next host would think again | same | no |

**quarantine** — a host that broke the json promise is skipped by json asks for that model, on
this machine, for 7 days. non-json asks still use it. a repeat fault restarts the 7 days; no
earlier retry. every other fault is forgotten once the ask ends. no fault bans a host forever.

- each hop is bounded at 10 min, so a stalled host ends in a named error, never a hang
- no floor: a fault marked as a host's that names no admitted host walks the rest one host per
  send, as `floor` does
- `retry-after` is reported, not waited on. under `floor` a faulted host gets one send, then the
  next host is tried; without `floor` the openai client retries the send twice, up to 60s each
- a host stepped past may still bill (an empty reply, an aborted hop). that spend shows in
  openrouter's activity log, not in `cash.total`

## thought cap — effort

cap a thinker's thought per ask with rhachet's `effort`, sent as openrouter's `reasoning`:

```ts
const result = await brainAtom.ask(
  { role, prompt, schema: { output }, effort: { budget: { tokens: 6000 } } },
  context,
);
result.metrics.size.tokens.thought; // thought spent, or null where the host reports none
```

| `effort` | sent as |
| --- | --- |
| unset | no `reasoning` key |
| `{ budget: { tokens: N } }` | `reasoning: { max_tokens: N }`, N a positive integer |
| `'low'` · `{ level: 'low' }` | `reasoning: { effort: 'low' }`, a level in `spec.supports.effort` |

- an `effort` ask goes only to hosts that list `reasoning`; a budget, only to hosts whose output
  limit exceeds it
- `thought` is part of `output`, never on top of it
- a host may ignore a budget; `tokens.thought` shows what each ask spent
- a reply that spent every output token on thought is refused (`defect: 'all-thought'`) as a
  `ConstraintError`, with the budget or level to set
- the types come from ehmpathy/rhachet#595, patched locally (`patches/rhachet@1.50.0.patch`)
  until it ships

## supply report

```ts
import type { SupplyReport } from 'rhachet-brains-openrouter';

const supply = (result as unknown as { supply: SupplyReport }).supply; // not in rhachet's BrainOutput
// supply.provider       who served
// supply.generationId   audit via GET /generation
// supply.attempts       each host tried, in order
// supply.choice         hosts left after each filter, each rate, and the sort
// supply.cache          { family, tokens: { prompt, cached }, hit, warm, flagged, recorded }
//                       what the reply read from cache. hit: the share of the prompt read
//                       from cache, cached ÷ prompt, 0 to 1. warm: this machine served the
//                       same head on that host before the ask was sent, within 5 min. flagged:
//                       the host this reply left flagged, else null. recorded: false when this
//                       machine's disk could not hold the records — the reply still returns
```

`supply.attempts` ends on the serve in both supply modes: the last row is marked `served`, each
row before it a host fault.

- **floor** — one row per endpoint tried, in walk order
- **no floor** — one row per endpoint dropped after a host fault, then the serve

`metrics.cost.cash.total` is openrouter's charge (`usage.cost`) for the reply that served. the
per-token breakdown is a `spec` estimate and may not sum to it.

## refusals

| when | error |
| --- | --- |
| a filter word is unknown or malformed | `ConstraintError`, before any call — the valid set |
| no host keeps every filter | `ConstraintError`, before any call — the filter that emptied the set; each `cache` step names its own fix |
| an id openrouter does not list, or has withdrawn | `ConstraintError` — the nearest live ids |
| a tier line with no live model | `ConstraintError`, before any call |
| a pattern, e.g. `openrouter/*/*` | `ConstraintError` |
| a malformed `effort`, or a level not in `spec.supports.effort` | `ConstraintError`, before any call — the valid shapes |
| `sort=latency` under `floor` | `ConstraintError`, before any call |
| every qualified host faults, or two stall | `MalfunctionError` — each attempt, `retry-after`, the last host's reason |
| no `floor`, and the host cuts its body or stalls | `HostFaultError` (`fault: body-cut` · `stalled`) — add `floor` to step past |
| a reply all thought, no answer | `ConstraintError` (`defect: 'all-thought'`) — the budget or level to set. `MalfunctionError` if the host thought far past the budget, since no budget fixes that |
| the response names a host the call did not accept | `MalfunctionError` — the answer is withheld |
| 402 no credits · 401 bad key | `ConstraintError` — the credits page, or the keyrack fill |

## cache

on disk at `~/.rhachet/storage/repo=openrouter/role=any/cache/`, shared by every process on the
machine. the api key never enters a cache key.

| read | held |
| --- | --- |
| model catalog | 60 min |
| endpoint list, per model | 30 min (openrouter's throughput window) |
| zero-retention list | 60 min fresh, then served stale up to 24h while it refreshes (`zdr: true` still guards each call) |
| tier pick | 7 days, or until dated for withdrawal |
| json quarantine, per model × host | 7 days |
| served heads, per model × host — up to 64 families, each at its first serve | 5 min |
| cache evidence, per model × host: warm misses (each ≥ 1,024 prompt tokens) and reads | 5 min from the last |
| … and in the same record, the flag: 2 warm misses and no read in one window | 7 days from the last such miss, or until it reads |

an ask is warm only if its head was served on that host before the ask was sent, so a cold burst
never flags a host. a wrong flag clears on the host's next read, after 7 days, or at once when you
delete its file, `openrouter.cache-evidence.*` in the cache dir; the other records stay.

## tool use

tools go via openrouter's openai-compatible function calls. a slug is sent as `[a-zA-Z0-9_-]`
(`weather.lookup` ↔ `weather_lookup`); two slugs that collide are refused before any call. with
tools plugged, the output schema must be `z.string()`.

## credentials

a context is required; no environment fallback.

```ts
// keyrack
genContextBrainSupplier('openrouter', { creds: { keyrack: { owner: 'ehmpath', env: 'prod' } } });

// per-request getter (vault, kms, multi-tenant)
genContextBrainSupplier('openrouter', {
  creds: async () => ({ OPENROUTER_API_KEY: await vault.get(`tenant/${tenantId}/openrouter`) }),
});
```

## sources

- [openrouter api reference](https://openrouter.ai/docs/api-reference/chat-completion)
- [openrouter provider route docs](https://openrouter.ai/docs/features/provider-routing)
- [openrouter models](https://openrouter.ai/models)
