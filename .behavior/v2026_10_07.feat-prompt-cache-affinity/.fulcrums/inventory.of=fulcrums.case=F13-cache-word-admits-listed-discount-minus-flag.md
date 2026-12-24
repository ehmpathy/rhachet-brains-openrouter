# F13 — `cache` admits a host that lists a cache discount and is not flagged

- **fork**: the word and its test.
  - word: (a) bare `cache` · (b) `cache=required` · (c) `cacheable`
  - test: (i) listed `input_cache_read` < `prompt` rate, minus hosts this machine flagged ·
    (ii) the catalog's `supports_implicit_caching` · (iii) any listed `input_cache_read`
- **taken**: (a) + (i).
  - a bare word matches `floor` and `affinity`'s former shape. the wisher asked to "request
    cacheability"
  - (ii) reads `false` on hosts that hit 7 of 7. (iii) admits hosts whose cache read costs the
    same as input (`relace` on glm-5.3-flash, `akashml`, `open-inference`), so a read saves naught
  - the flag (F4) catches a host that lists a discount and reads none: `relace` on flash lists
    $0.01/M against $0.05/M input, and read the cache on 1 of 8 warmed asks
    (`research.cache-fanout`)
- **rework**: clean — one check in `getAllPromiseChecks`, one word in `VALID_WORDS`
- **confidence**: 75% — the word is a guess; the test is measured on 4 hosts of one model
- **where**: vision § the contract
- **verdict**: —
