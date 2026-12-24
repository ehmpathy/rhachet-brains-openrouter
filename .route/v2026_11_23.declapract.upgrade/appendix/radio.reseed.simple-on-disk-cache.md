## .what

bump `simple-in-memory-cache` and `with-bottleneck` onto releases whose declared `domain-objects` pins `helpful-errors@1.7.x`, then release.

## .why

hygiene, not a lint gate. `simple-on-disk-cache@1.8.1` declares two deps that pin `domain-objects@0.31.9` → `helpful-errors@1.5.3`, so consumers install the cyclic 1.5.3. neither edge runs: `simple-in-memory-cache@0.4.2` requires only `iso-time`, and `with-bottleneck@0.1.1` requires `helpful-errors` direct (1.7.3). so dpdm in a consumer never reaches the cycle through this package.

## .done when

- a `simple-on-disk-cache` release whose install tree carries no `helpful-errors@1.5.3`
