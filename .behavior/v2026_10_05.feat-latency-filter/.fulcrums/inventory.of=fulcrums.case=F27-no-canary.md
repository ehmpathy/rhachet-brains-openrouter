# F27 — no canary ask before a large send

- **the fork:** a 1-token canary before prompts over 50k tokens · always · never
- **taken:** never
- **why, at the time:** 30 canary/real pairs on `phala`, `wafer`, `deepinfra/fp8`
  (`appendix/research.canary-probe.v2026_10_06.json`): canary time did not predict the real ask
  (`phala` canary 1.9s → real first token 0.3s; `deepinfra` canary 0.35s → real 33 tok/s, another
  0.35s → 215 tok/s). it cannot see speed (`phala` crawled on 6 of 10 real asks after fine
  canaries). no host was down, so it caught naught; uptime 5m/30m and the record cover "down now".
  it would add 0.2–2s to every large ask
- **rework:** clean — add it later as one step before the send
- **confidence:** 85%
- **where:** —
- **verdict:** —
