# Implementation Plan: replay-catalog

## Overview

The main agent runs the tasks itself, in order. Tasks 1 and 2 change files outside `scripts/build-catalog/` that the owner approved (catalog-types, the named `apps/web` files, `tsconfig.node.json`, `scripts/validate/detector-run.ts`, `observatory-map` requirements). Tasks 3 to 8 build the folder from the pure function outward. Tasks 9 to 11 are the contract tests and the jsdom check. Task 12 runs every check once.

Rules for every task:

- Language: TypeScript, ES modules, `strict`. English only.
- Code files stay at or under 150 lines. `types.ts` and `validate.ts` are at or over that now: put new code in new files and give the existing files only fields and call lines.
- Tests sit next to the code. Property tests are `*.property.test.ts` with fast-check.
- Write only to: `scripts/build-catalog/`, `catalog/`, `scripts/validate/detector-run.ts` and its test, the named `packages/catalog-types/src/` files and their tests, in `apps/web` the files `src/test-support/*`, `src/theatre/Theatre.tsx` and the tests they need, `tsconfig.node.json`, `package.json` (one script line), and `.kiro/specs/observatory-map/requirements.md`. Never write `reference/`, `validation/`, the engine, the adapters or the settings file.
- Never run `npm run validate`: it rewrites the scoreboard.
- Test sub-tasks are not marked optional: the owner asked for them.

## Tasks

- [x] 1. Add `missingWitnesses`, `hoursAfterOnset` and the provenance check
  - [x] 1.1 Add the fields and their checks in `packages/catalog-types`
    - `types.ts`: `ReplayBundle.missingWitnesses: readonly string[]`; `CatalogEntry.missingWitnesses: readonly string[]` and `CatalogEntry.hoursAfterOnset: number`, each with a one-line comment.
    - New `src/lists.ts`: `checkMissingWitnesses(x, path)` accepts a list of non-empty strings, else fails with the path. Call it in `validateReplayBundle` after `creditLines` and in `checkEntry`. Add the `hoursAfterOnset` check (finite, at least 0) to `checkEntry` through a small new helper file, so `validate.ts` gains call lines only.
    - Update the check-order comments of `validate.ts`, and the hand-built bundles and entries in `validate.test.ts`, `validate.property.test.ts` and `types.test.ts` so they carry the fields. Add examples: missing field, a number in the list, an empty string, a negative or `NaN` `hoursAfterOnset`.
    - _Requirements: 10.1, 10.2, 12.1, 12.2, 12.5_
  - [x] 1.2 Write `provenance.ts` and call it from `validateReplayBundle`
    - Export `checkProvenance(bundle, kind): string | null`. Walk the bundle with an explicit stack. An object is a Fact when it has a `sourceId` list of strings and a `certainty` text. Recorded: reject a source id that starts with `simulation:`. Simulation: reject a source id without that prefix and any certainty other than `inferred`. Return the path of the first failing field. Never throw.
    - Call it last in `validateReplayBundle`. Export nothing new from `index.ts` unless a later task needs it.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_
  - [x] 1.3 Write property test for the provenance check
    - **Property 7: The provenance check works in both directions**
    - **Validates: Requirements 11.1, 11.2, 11.3, 11.4**
    - Also test a 10,000-level nested object and `null`, a number and an array: no throw.
  - [x] 1.4 Update the web test data and add the Theatre line
    - `iberia-test-bundle.ts`: add `missingWitnesses: []`. `test-catalog.ts`: add `missingWitnesses: []` and `hoursAfterOnset` 3 for the recorded entry and 13 for the simulation entry.
    - `iberia-test-bundle.simulation.ts`: replace the content with the Test_Bundle mapped by a helper (in a new file in `test-support/`) that walks the whole object, prefixes every `sourceId` entry with `simulation:` and sets every `certainty` of an object that has a `sourceId` to `inferred`, series included. Keep `kind` "simulation" and the name.
    - `Theatre.tsx`: read the bundle with `useBundle()`; when `missingWitnesses` is not empty render one `<p>` "Not in this replay: a, b" above the sheet; render nothing when empty.
    - Tests: the simulation bundle passes `validateReplayBundle`; the recorded one has no `simulation:` id; the Theatre shows the line for a bundle with two ids and no line for an empty list (add to `Theatre.test.tsx`).
    - _Requirements: 10.3, 10.4, 10.5, 11.6, 12.4_
  - [x] 1.5 Amend Requirement 5.5 of `observatory-map`
    - Already worded in `.kiro/specs/observatory-map/requirements.md` (5.2, 5.3 and 5.5). Check the three lines match the code of 1.1 and 1.2 and fix any difference.
    - Run `npx vitest run packages/catalog-types` and `npm test --workspace @flatline/web`. Every existing test must pass.
    - _Requirements: 11.7, 11.8_

- [x] 2. Add the two `RunOptions` fields and put the folder under typecheck
  - [x] 2.1 Edit `scripts/validate/detector-run.ts`
    - Add optional `onBin?(bin, result)` and `bins?` to `RunOptions`. The loop reads `options.bins ?? WINDOW_BINS` and calls `onBin` after each successful `updateZone`. Add a one-line comment for each. Nothing else changes in `scripts/validate/`.
    - _Requirements: 13.2, 13.4_
  - [x] 2.2 Write the default-behaviour test
    - In a new `scripts/validate/detector-run-options.test.ts`, run a fixed zone window with no options, with `{ bins: 96, onBin: noop }` and compare the summaries with `toEqual`; then check that `onBin` is called once per bin and that `bins: 12` stops after 12 bins.
    - _Requirements: 13.3_
  - [x] 2.3 Edit `tsconfig.node.json`
    - Add `"scripts/build-catalog/**/*.ts"` to `include`. Add a `{ "path": "packages/catalog-types" }` reference if the build-catalog code needs it. Run `npm run typecheck`.
    - _Requirements: 13.1_

- [x] 3. Write the pure `buildBundle` function
  - [x] 3.1 Write `scripts/build-catalog/steps.ts`
    - Per zone, call `runZoneWindow` with `onBin` to collect every `ZoneResult` and `bins` from the input, then `hindsightCurve` over the same observations. Set `hindsight` true on the second list and false on the first. Return `EngineResult`.
    - _Requirements: 2.1, 2.2, 2.3_
  - [x] 3.2 Write `scripts/build-catalog/bundle.ts`
    - `buildBundle(input)` as in the design: the stride keeps every k-th Engine_Bin, every zone gets a result at every kept bin, a zone without witnesses stays in, `missingWitnesses` is copied, `creditLines` and `account` are copied, `kind` follows `factSource`. It reads no file, no clock, no network.
    - After assembling, call `validateReplayBundle` on the result and return an error with the failing path.
    - Use small hand-made inputs in tests; no fixtures yet.
    - _Requirements: 2.4, 2.5, 2.6, 7.1, 7.2, 10.1_
  - [x] 3.3 Write unit tests for the function
    - Hindsight flags; an empty-witness zone; the stride; the same input twice gives equal bundles; a recorded input whose descriptors carry `simulation:` ids is rejected, and a simulation with a `measured` Fact is rejected.
    - _Requirements: 2.2, 2.3, 2.5, 2.6, 7.4, 11.2, 11.3_
  - [x] 3.4 Write property tests for shape and determinism
    - **Property 1: Written bundles are valid and survive JSON**
    - **Property 2: Every bin has an entry**
    - **Property 3: Same inputs, same bytes**
    - **Validates: Requirements 5.1, 7.4, 9.1, 9.2, 9.3**

- [x] 4. Add counts, cells and series to the function
  - [x] 4.1 Check what the engine exposes for heartbeat counts
    - Read the engine result and `countHeartbeat`. If `k` and `n` of a heartbeat Family can be obtained from the final state, use them; otherwise write null for those Facts. Record the finding in a comment at the top of `counts.ts`.
    - _Requirements: 3.1_
  - [x] 4.2 Write `counts.ts`
    - `familyCounts` per kept bin and Family: Facts "expected" and "silent", unit `count`, certainty `measured` for a recorded bundle and `inferred` with `simulation:` source ids for a simulation, null when not countable. Device ids are used to count and dropped.
    - _Requirements: 3.1, 3.4_
  - [x] 4.3 Write `cells.ts` and the cell part of `counts.ts`
    - 1-degree latitude bands, longitude step in whole degrees so that the cell is at least 100 km wide at the highest latitude of the band, `cellId` `x/y`, `cellSizeKm` 100, centre as position, `zone` only when all devices of the cell share it, `count` is the devices of the cell not silent in the bin. No cell for a Family with no positions.
    - _Requirements: 3.2, 3.3_
  - [x] 4.4 Write `series.ts`
    - One `WitnessSeries` per zone and Family with an engine dark share: `points` from the Family dark share mean, `rawPoints` null for all, `creditLine` and `ownerUrl` from the registry, certainty `inferred`. For a witness that is not storable the points come from engine output only.
    - _Requirements: 4.1, 4.2_
  - [x] 4.5 Write unit and property tests
    - Counts: null never zero; cells: no device id, no call sign anywhere in the serialised bundle; series: `rawPoints` null for IODA and RIPEstat.
    - **Property 6: Cells are at least 100 km and never a device**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 4.1**

- [x] 5. Write the fixture loaders
  - [x] 5.1 Write `scripts/build-catalog/fixtures.ts`
    - Read fixtures through `FixtureFs` and `loadWindow` of `scripts/validate`. Return `BuildInput` per event: observations and reports per Engine_Bin, descriptors, device positions, credit lines (REE date through `creditLineFor`), and `missingWitnesses` as the sorted registry ids with no fixture for the event. A witness with no fixture gives no value and no series.
    - _Requirements: 2.4, 6.1, 6.2_
  - [x] 5.2 Write tests with a fake file system
    - Full fixtures; one witness absent (its id is in `missingWitnesses`, nothing invented); an event with no fixture of any witness (returned as skipped with its id).
    - **Property 8: A missing witness is named, never invented**
    - **Validates: Requirements 6.1, 6.2, 6.3, 10.1**

- [x] 6. Write the recorded-event builder and `main.ts`
  - [x] 6.1 Write `names.ts`, `budget.ts` and `index-file.ts`
    - `names.ts`: one name per event id (a place and a date); a test runs every name through the word rule ("blackout", "power outage", any case).
    - `budget.ts`: gzip level 9 size as `apps/web/build/sizes.ts` measures it; try strides 1, 2, 3, 4, 6; return the stride used or an error with the file and size at the longest stride.
    - `index-file.ts`: `CatalogIndex` with `generatedAt` as the ISO time of the latest last bin of the run, and per entry `missingWitnesses` and `hoursAfterOnset = (lastBin + 300 - assumedOnsetUtc) / 3600`.
    - _Requirements: 2.8, 5.2, 5.3, 5.4, 5.5, 10.1, 12.1, 12.3_
  - [x] 6.2 Write `main.ts` and the script line
    - Read `reference/events.json`, `reference/zone-time-zones.json` and `reference/onsets-verified.json` (`timeZone`, `verifiedAccount` with its quote). Stop with the zone code when a zone has no time zone. Build every recorded bundle with `buildBundle`, validate every bundle and the index, check the budget, then write under `catalog/` only, and only when everything passed. Print per event the missing witnesses and the stride.
    - Add `"build:catalog"` to `package.json` as in the design.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.7, 6.2, 6.3, 7.3_
  - [x] 6.3 Write tests
    - A missing zone time zone stops with the code and writes nothing; a failing validation stops with file and path; the budget falls back to a longer stride and states it; two runs on the same fake inputs write the same bytes; `hoursAfterOnset` is 3 for a full recorded window.
    - _Requirements: 1.2, 1.3, 1.4, 5.1, 5.4, 5.5, 12.3_

- [x] 7. Write the scenario and the seeded generator
  - [x] 7.1 Write `scenario/scenario.json` and its own `zoneTimeZones`
    - At least 12 European zones, device count per Family and zone, the minute each zone goes dark as a cascade, silent share per zone (below 1), demand where a zone has a grid witness, recovery of zones, devices and demand over several hours, and one zone with `internetOnly` true and normal demand. Real device counts from fixtures where they exist; the others written in the file.
    - _Requirements: 8.1, 8.2, 8.3_
  - [x] 7.2 Write `simulate.ts`
    - A seeded generator (a small pure PRNG, no `Math.random`, no `Date`) turns the Scenario into observations and reports in the engine's common shapes, for 5 hours before the first dark zone and 13 hours after. Simulated device positions are the zone centre plus a seeded offset. Descriptors carry `simulation:`-prefixed ids.
    - _Requirements: 8.4, 8.9_
  - [x] 7.3 Write tests and the property test
    - The Scenario has at least 12 zones, one internet-only zone, silent shares below 1; its time zones agree with `reference/zone-time-zones.json` wherever both have the zone; the same seed gives the same output; a different seed gives a different output.
    - **Property 4: A simulation never claims to be measured**
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.7, 8.8**

- [x] 8. Build the simulation bundle
  - [x] 8.1 Write `simulation.ts` and wire it into `main.ts`
    - Call `buildBundle` with the simulated input, `factSource` "simulation", a name that starts with "Simulation" and follows the word rule. Type no result: for each zone, compare the level a reader would expect (from the Scenario) with the level reached; print zone, expected and reached for any difference and keep the engine's result. Add the entry to the index with `hoursAfterOnset` computed (13). The Catalog_Builder writes `catalog/simulation.json`.
    - _Requirements: 8.4, 8.5, 8.6, 8.9, 7.3, 12.3_
  - [x] 8.2 Write tests
    - `kind` "simulation"; the name; every Fact has `simulation:` source ids and certainty `inferred`; the bundle passes `validateReplayBundle`; `hoursAfterOnset` is 13; the mismatch printer names zone, expected and reached, and changes no result.
    - _Requirements: 8.5, 8.6, 8.7, 8.9, 11.3_

- [x] 9. Write the no-raw-value test and the remaining property tests
  - [x] 9.1 Write the no-raw-value test
    - Build a bundle with IODA and RIPEstat fixture values present (small committed or generated values in the test, no payload copied from the owner's API). Fail if any raw value occurs in the serialised bundle or index. Check `rawPoints` is null and the credit line and owner link come from the registry.
    - **Property 5: No raw value of a witness that may not be stored**
    - **Validates: Requirements 4.1, 4.2, 4.3, 9.4**
  - [x] 9.2 Check the property files are complete
    - Properties 1 to 8 each exist once, are annotated with their number and requirements, and run in `npx vitest run scripts/build-catalog packages/catalog-types`. Add any missing one.
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

- [x] 10. Write the scoreboard-exclusion test
  - [x] 10.1 Assert the simulation never reaches validation
    - In `scripts/build-catalog/`, a test runs the input discovery of `scripts/validate` (`fixture-discovery.ts`) over a fake file system that holds the simulation id and asserts that the id is in no event list, no control list and no scoreboard input. A second assertion greps the folder for imports of `scripts/validate` other than `detector-run`, `fixture-discovery` and the loaders, and fails on any call of the scoreboard builder.
    - _Requirements: 8.10_

- [x] 11. Write the jsdom check of the built site
  - [x] 11.1 Write the web check
    - A test under `apps/web/` (an existing test folder or a new `src/static-checks/` file, matching the style of that folder) reads `catalog/index.json` and every bundle of it from disk when the files exist. It renders the replay page and one theatre per bundle with jsdom, serving the files through a fetch stub. It asserts that the page lists every entry of the index, that each theatre loads (no "This replay file is not valid"), and that a bundle with a non-empty `missingWitnesses` shows the line. It prints what it saw (entry ids, bin counts, missing witnesses). When `catalog/` is absent the test is skipped with a stated reason, never passed silently.
    - _Requirements: 9.5, 10.3_
  - [x] 11.2 Add the committed files to the check
    - After `npm run build:catalog` has been run once (task 12 does it), the same test runs against the real files. Until then, run it against `build:catalog` output produced into a temporary folder by the builder's own functions.
    - _Requirements: 9.1, 9.5_

- [x] 12. Final check: lint, typecheck, test, build:catalog and the web build
  - Run each once, in this order: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build:catalog`, then `npm run build --workspace @flatline/web`. Fix any failure and run only the failing command and the ones after it. Report: the size of each `catalog/*.json` file compressed, the stride of each, the missing witnesses per event, the level reached against the level expected per simulated zone, and the output of the jsdom check. Do not run `npm run validate`.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 9.6_

## Notes

- Each task references the requirements it satisfies. Requirements 10 to 13 are the approved outside changes.
- The simulation expectation printer in task 8 never edits a result.
- Hand-written test bundles in `apps/web` that fail the new checks get the new fields in the task that adds the check.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["1.4"] },
    { "id": 4, "tasks": ["1.5"] },
    { "id": 5, "tasks": ["2.1"] },
    { "id": 6, "tasks": ["2.2"] },
    { "id": 7, "tasks": ["2.3"] },
    { "id": 8, "tasks": ["3.1"] },
    { "id": 9, "tasks": ["3.2"] },
    { "id": 10, "tasks": ["3.3"] },
    { "id": 11, "tasks": ["3.4"] },
    { "id": 12, "tasks": ["4.1"] },
    { "id": 13, "tasks": ["4.2"] },
    { "id": 14, "tasks": ["4.3"] },
    { "id": 15, "tasks": ["4.4"] },
    { "id": 16, "tasks": ["4.5"] },
    { "id": 17, "tasks": ["5.1"] },
    { "id": 18, "tasks": ["5.2"] },
    { "id": 19, "tasks": ["6.1"] },
    { "id": 20, "tasks": ["6.2"] },
    { "id": 21, "tasks": ["6.3"] },
    { "id": 22, "tasks": ["7.1"] },
    { "id": 23, "tasks": ["7.2"] },
    { "id": 24, "tasks": ["7.3"] },
    { "id": 25, "tasks": ["8.1"] },
    { "id": 26, "tasks": ["8.2"] },
    { "id": 27, "tasks": ["9.1"] },
    { "id": 28, "tasks": ["9.2"] },
    { "id": 29, "tasks": ["10.1"] },
    { "id": 30, "tasks": ["11.1"] },
    { "id": 31, "tasks": ["11.2"] },
    { "id": 32, "tasks": ["12"] }
  ]
}
```
