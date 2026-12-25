# F36 — a supply test that names its error via the atom stays, for its own change

- **the fork:** move main's composed-error case out of the supply suite in this change · leave it,
  and catch it for a change of its own
- **taken:** leave it. `getOneSuppliedCompletion.test.ts` imports `getOneAskErrorNamed` from
  `../atom/` on main already (main's line 6, used at 756); this diff only carries the case forward.
  to move it, the atom suite would take the supply suite's host fakes (`genOpenAiFakeByHost`,
  `genSdkFake`), which ripples into files this change never opened
- **rework:** dirty for this change — a new atom case with its own fakes; clean on its own
- **confidence:** 85%
- **where:** `getOneSuppliedCompletion.test.ts` [case2] of the admitted-set block
- **verdict:** open — raised by enroll-impl-arch-defects blocker.1, 5.1 i004; caught as a dream
