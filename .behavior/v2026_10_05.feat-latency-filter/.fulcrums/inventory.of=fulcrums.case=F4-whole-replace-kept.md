# F4 — a written filter segment still replaces the default whole

- **the fork:** keep whole-replace (to loosen latency, write the full segment) · merge the default under a written segment, per key
- **taken:** whole-replace. it is the extant, documented contract ("the default does not merge in"); a merge would change what every extant filtered slug means
- **rework:** clean for this route; a merge later is a contract change, so it would be dirty then
- **confidence:** 90%. cost: to loosen one bound, a caller restates four words
- **where:** `asAtomTarget.ts`
- **verdict:** —
