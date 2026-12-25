# F35 — `genBrainAtom` wires the global `fetch` and `console` into the supply context

- **the fork:** inject `fetch` and a log channel through the atom's own context · wire them at the
  composition root, where every other supply dependency is wired
- **taken:** the composition root. `genBrainAtom` already wires `sdkOpenRouterEndpoints`, the two
  per-process daos, and the openai client there; each operation below it takes them by context,
  so each is swapped in tests (`genSupplyRecordFake`, an injected `fetchFn`). a log channel on the
  atom's public context would be a contract change rhachet does not declare; `console.warn` follows
  the extant channel (`getAllZdrTagsByModel`)
- **rework:** clean — a field on the supplier context, once rhachet declares a log channel
- **confidence:** 80%
- **where:** `genBrainAtom.ts`
- **verdict:** open — raised by arch-hazards-behavior nitpick.3, 5.1 i001
