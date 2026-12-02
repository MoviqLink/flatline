---
inclusion: always
---

# Repository structure

```
.kiro/             steering, specs, hooks, agents (never git-ignored)
packages/engine    detection, fusion, attribution, magnitude (pure)
packages/adapters  one folder per witness: parse and normalise
packages/catalog-types  types of the replay bundle, the catalogue index and the scoreboard headline, and the validator of a bundle (shared by apps/web and the replay catalogue)
apps/web           map, replay theatre, scoreboard, sentinel page
apps/worker        cron collector, API, /lite, sentinel intake
catalog/           replay bundles generated from open archives (JSON)
fixtures/          recorded payloads for tests (small, trimmed)
reference/         independent reference results used as acceptance targets
validation/        generated scoreboard (never edited by hand)
scripts/           build-catalog, validate, record-fixtures
mcp/outage-lab     MCP server that gives the agent real data windows
power/             "add a witness" Kiro power
docs/              SOURCES.md, METHOD.md (the science), KIRO.md (how Kiro was used)
```

## Rules

- The engine never imports from adapters, apps or scripts.
- Adapters never import from apps.
- Generated files start with a header naming the script and inputs that produced them.
- A new witness is one adapter folder, its fixtures, a contract test and one entry in the witness registry. Nothing else changes.
- `reference/` is read-only for the agent. It is the acceptance target, not something to adjust.
