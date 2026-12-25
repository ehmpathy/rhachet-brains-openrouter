# F34 — walk asserts compare each attempt by tag and outcome; observed figures have their own cases

- **the fork:** assert each attempt whole, `observed` included · assert tag and outcome, and test the
  observed figures in cases built for them
- **taken:** tag and outcome in the trail asserts. a streamed hop's `observed` holds measured
  timings (`total`, `firstToken`, `widestGap`, `speedTps`) that vary per run; a whole-object assert
  on them is either flaky or masked to a shape. the figures are asserted where they are the subject:
  `getOneFloorCompletion.test` [case15] (a latent cancel has no first token), the socket suite
  [case7] (a crawl shows a first token and a speed under the floor), `asObservedPhrase.test`, and
  the masked snapshots that render each `observed` shape
- **rework:** clean — a masked whole-object assert in each trail case
- **confidence:** 80%
- **where:** `getOneFloorCompletion.test.ts`, `getOneSuppliedCompletion.test.ts`, `getOneAdmittedSetCompletion.test.ts`, the two local-server integration suites
- **verdict:** open — raised by behavior-intent-coverage nitpick.2, 5.1 i001
