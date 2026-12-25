# figure-source

> host F = an openrouter host whose name this repo's identity clamp forbids, since it is also the predecessor provider's name. its real tag is in the route appendix cited here.

## .the term

**figure source** — the origin of a number this package shows about a host or a call. one of
three values:

| source | means | example |
|---|---|---|
| `reported` | openrouter publishes it on the endpoints api | `latency_last_30m.p99` 9.3s |
| `estimated` | this package computes it from reported figures | slow-end speed = reported p50² ÷ reported p90 |
| `observed` | this call showed it | first token at 1.0s; 16.3 tok/s over 2s |

shape: a label on every figure — `(reported)`, `(estimated)`, `(observed)` — in funnel steps,
refusals, and log lines; and a grouped record, `output.supply.time = { reported, estimated,
observed, cause }`.

## .etymology — why these three words

each word names **who stands behind the number**, which is the one question a reader must answer
before they trust it.

| rejected | why not |
|---|---|
| `published` | true of openrouter's figures, but it names the act, not the source; it stays only in prose about what openrouter does |
| `measured` | both openrouter and this call measure; the word cannot tell them apart |
| `expected` | names a use (`expectedMs`), not an origin; an expected figure can be reported or estimated |
| `detected` | implies a threshold crossed; most figures cross none |
| `derived` | accurate for the estimate, but reads as exact; `estimated` admits the error a reader must weigh |
| `actual` | implies the others are false; a reported p99 is actual too, over a different set of calls |

`reported` · `estimated` · `observed` are plain words a host operator, an on-call engineer, and a
reviewer each read one way, with no gloss.

## .the evidence

one host, one hour, three figures that disagree (`phala`, deepseek flash, 2026-10-05, 15:06,
`.behavior/v2026_10_05.feat-latency-filter/appendix/research.speed-tail-probe.v2026_10_05.json`):

- reported p50 throughput: 52 tok/s
- estimated p90 (p50² ÷ reported p90 108): 25.0 tok/s
- observed on its slow calls: 16.3–22.1 tok/s; its fast calls 82.3–113.4 tok/s

an unlabeled "25 tok/s" reads as a fact openrouter stands behind. it is an estimate, and on this
two-cluster host it runs high. the label is what lets a reader weigh it.

the same read shows the inverse on one-cluster hosts: estimated p90 runs low (`inference-net` 19.9
vs observed slowest 23; host F 32.3 vs 42.7).

## .attributes

- every figure carries exactly one source
- a figure's source never changes once shown; a later read is a new figure
- `cause` in the time record is not a figure; it is a verdict over figures, and carries none

## .invariants

- an `estimated` figure is never shown unlabeled
- a `reported` figure and an `observed` figure are never merged into one value; the record keeps
  them in separate groups
- a step, refusal, or log line that shows a host figure names its source

## .see also

- `.behavior/v2026_10_05.feat-latency-filter/.fulcrums/inventory.of=fulcrums.case=F16-figure-source-labels.md` — the wisher's rule
- `ref.openrouter-host-figures._.md` — what openrouter reports
