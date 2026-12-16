# F3 — exclude the rhachet peer+devDep tree from dpdm

## the fork

after the rebase onto main (a8e7bfa), `test:lint:cycles` reports 8 cycles beyond the known
helpful-errors@1.5.3 one. each sits inside rhachet's own tree:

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

## confidence — 80%, and why it is low

- the rule names `devDependencies`; a peer is both shipped-by-consumer and declared-by-us. a
  reader may class a peer as prod
- the old head (184ef21) did not report these 8 cycles, and the lockfile diff on rhachet is only
  main's type-only patch hash. why dpdm now walks rhachet's dist is not proven

## where

`.dpdmrc.yaml`

## verdict

open — for the council.
