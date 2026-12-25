# F15 — a tie in rate and speed breaks by tag, last

- **fork**: (a) add a final tie-break by endpoint tag · (b) leave ties to the catalog's list order
- **taken**: (a). ties in input rate are common (flash: 10 hosts at $0.30/M). the rank breaks them
  by p50, then by the order openrouter lists them. a catalog refresh may reorder that list, and a
  fan that straddles a refresh would then split. a tag sort makes the order a function of the
  rates and speeds alone
- **rework**: clean — one comparator term
- **confidence**: 85% — a p50 change at refresh still reorders equal-rate hosts; that split is
  bounded by the catalog cache window and is named in the vision
- **where**: vision § the contract
- **verdict**: —
