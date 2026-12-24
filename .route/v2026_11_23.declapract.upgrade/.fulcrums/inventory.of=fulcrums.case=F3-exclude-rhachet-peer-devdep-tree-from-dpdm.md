# F3 — exclude the rhachet peer+devDep tree from dpdm

## the fork

`test:lint:cycles` reports 8 cycles beyond the helpful-errors@1.5.3 one. each sits inside
rhachet's own tree:

- domain-objects@0.31.7 — `DomainObject` ↔ `hydrateNestedDomainObjects` (ours is 0.34.0)
- aws-sdk sts clients — `STSClient` ↔ `auth/httpAuthSchemeProvider`, across five versions
- declastruct-aws@1.5.2 — `contract/sdks/index` ↔ `getDeclastructAwsProvider`

prod `src` reaches them through `rhachet/brains` (`BrainSpec`, a value import).

- A: one `.dpdmrc.yaml` entry for rhachet, with the cycles and upstream cited
- B: hold `test-lint` red until rhachet, domain-objects, and aws-sdk ship cycle-free

## taken — A, and why

rhachet is a `peerDependency` and a `devDependency`, never a `dependency`. this package never
ships it; each consumer installs its own. `.dpdmrc.yaml` allows one cited entry per third-party
devDependency. the aws-sdk cycles are aws-sdk's own design, so B never ends.

the helpful-errors cycle still shows: it arrives through iso-price, a real `dependency`. so the
entry hides no cycle this package ships.

## rework

clean — delete one yaml entry.

## the cause — present before the rebase, never introduced by it

the 8 cycles predate the rebase. the rebase changed no edge that reaches them.

| evidence | reads |
|---|---|
| pr #37 run 45328883131, head 184ef21 (pre-rebase), `suite / test-lint` | the same 9 cycles, in the same order |
| pr #37 run 49707605119, head 3ed8b7b (post-rebase) | the same 9 |
| `git diff --text 184ef21 HEAD -- pnpm-lock.yaml` | two changes only: rhachet@1.50.0 gains main's `patch_hash=0cc147…` (7 `.d.ts` files, no js), and `rhachet-roles-ehmpathy` 1.39.7 → 1.42.0 (a devDependency `src` never imports). no domain-objects, aws-sdk, or declastruct-aws line moves |
| `BrainSpec` from `rhachet/brains`, value use (`new BrainSpec`) | in `BrainAtom.config.ts` and `AtomSlug.unlisted.ts` at both heads |
| dpdm 4.0.1 package lookup | node's own lookup, so `exports` subpaths are found; the patched and unpatched install paths are found alike |

the claim "appeared only after the rebase" came from the blocker's earlier "one runtime edge"
read. that read traced the helpful-errors cycle alone and never counted the other 8. corrected
in `blocker/3.1.repair.test.defects.md`.

## confidence — 90%, and why it is not higher

the rule names `devDependencies`; a peer is both shipped-by-consumer and declared-by-us. a
reader may class a peer as prod. the cause is proven.

## where

`.dpdmrc.yaml`

## verdict

ruled — the entry holds, scoped to rhachet's tree (director, 2026-12-24). the cause is recorded
above.
