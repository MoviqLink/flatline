---
name: add-a-witness
description: Use when adding a new witness (a data source) to Flatline. Covers the six steps in order, from reading the source's terms to running the checks, and ends with one adapter folder, its fixtures, a contract test and one registry entry.
---

# Add a witness

A witness is a population of devices, or a signal, tied to a zone. Adding one changes exactly four things: one adapter folder under `packages/adapters/src/<witness>/`, its fixtures under `fixtures/<witness>/<event>/`, a contract test next to the adapter, and one entry in the witness registry in `packages/adapters/src/registry/`. Nothing else changes. If the witness needs a change in the engine, the apps or the scripts, say so in the report and stop.

This skill mirrors `.kiro/agents/witness-builder.md`. Read that file first. If the two ever differ, the agent file wins.

The payload shapes (device, level, heartbeat), the `Observation` each one produces and the adapter error codes are in [reference.md](reference.md).

## Outage Lab tools

The Outage Lab server in this power's `mcp.json` is read-only and works on recorded data only.

- `list_witnesses`: see how the existing witnesses are registered and which have fixtures.
- `list_events`: see the events, their onsets and which fixtures exist for each.
- `window`: read a recorded data window as bins of `{ expected, reporting, silent }`. Use it to see what an existing witness looks like and to check the output of your adapter against recorded evidence.
- `target`: read the reference value for the same event and statistic, with its tolerance and the matching section of `reference/METHOD.md`.
- `compare`: compare an engine value with the reference value. It answers `not-built-yet` while the engine is missing. That is an answer, not an error.

## Step 1. Read the terms, and the row in `docs/SOURCES.md`, before any code

1. Find the source in `docs/SOURCES.md`: the endpoint list and the table "Terms of use and attribution".
2. If the source has no row in that table, stop. Write no code. Report that `docs/SOURCES.md` needs a row first: source, terms, what binds us, credit line, and whether payloads may be recorded in the repository. The row is written by a human, before any code exists. The agent does not edit `docs/SOURCES.md`.
3. From the row, state in your report: the credit line (copy it exactly), whether recorded payloads may be committed, and whether the browser may read the source directly.
4. If payloads may not be redistributed, the fixtures folder for the source is git-ignored with only a `README.md` kept, as `fixtures/ioda/` and `fixtures/ripestat/` are. Its contract test must then skip with a clear message when the files are absent.

## Step 2. Record and reduce a fixture

1. Fixtures are small, trimmed, field-reduced copies of real responses, with structure and field names unchanged, under `fixtures/<witness>/<event>/`. Round coordinates as `fixtures/README.md` describes. Drop device ids and addresses. The one exception is the amateur radio call sign (see `privacy.md`).
2. You cannot fetch from the network. If no recorded payload exists, say what must be recorded and how, and stop before writing a contract test against invented data. Never invent a payload and present it as recorded.
3. Use `list_events` and `window` to pick an event and window where an existing witness shows the behaviour you want to compare against.

## Step 3. Write a parser with guards that never throw

1. Look at an existing adapter under `packages/adapters/src/` and copy its shape: the common `Observation` type, the registry, the tests. Do not invent a second pattern.
2. Put the parser in its own folder, `packages/adapters/src/<witness>/`. It turns a raw payload into `Observation`s.
3. It never touches the network, the file system or the clock. Time and data are arguments.
4. It never throws on bad input. Guard every field and report failures with the adapter error codes in [reference.md](reference.md).
5. A value the source did not publish is missing, never zero. A source that cannot be reached is not evidence of an outage.
6. Devices are counted and never identified.

## Step 4. Add a registry entry: family, maximum age, storable flag

Add one entry to the witness registry in `packages/adapters/src/registry/`:

- `family` and its correlation group. The family decides whether the witness counts toward "confirmed", which needs two independent families (`science.md`).
- `maxAgeSeconds`, with the cadence from `docs/SOURCES.md` as the reasoning, in a comment. Beyond it the witness is stale and contributes no evidence.
- The credit line exactly as written in `docs/SOURCES.md`.
- `storable`: whether payloads may be committed or stored. It follows the row of the terms table.

## Step 5. Write the contract test and the properties

1. The contract test sits next to the adapter. It runs the adapter on the recorded fixtures and checks counts and shapes.
2. Where `reference/` holds an expected value for the same window, test against it. Use `target` to read it and `window` and `compare` to cross-check. Read `reference/` for that purpose only. It is the acceptance target, never something to adjust.
3. Add property tests in `*.property.test.ts` files (fast-check): the adapter never throws on arbitrary input, a missing value is never read as zero, and a device that reports several times in one window counts once.
4. Cover the known artefacts that apply to this witness (see `science.md`).

## Step 6. Run the validation

Run these three and report what failed, if anything:

```
npm run lint
npm run typecheck
npm test
```

Do not weaken a test or a lint rule to get green. A failing acceptance target is a finding to report. `npm run validate` rebuilds the scoreboard and is run by a human.

## Limits

- Never edit `reference/`, `fixtures/ripe-atlas/`, `.kiro/steering/`, `docs/SOURCES.md` or `LICENSE`.
- Do not change the engine, the apps or the scripts.
- Every figure the adapter emits carries its source, its observed and retrieval times and its certainty (`data-truth.md`). The engine must still answer without this witness.
- English only: code, comments and docs. No product name or logo of another company.

## Report

End with: the files you added, the credit line, whether payloads are committed or git-ignored and why (cite the row of the terms table), the commands you ran with their result, and anything left for a human.
