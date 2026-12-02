# Implementation Plan: Outage Lab

## Overview

The plan starts with the `.cache/` lint housekeeping, then builds the `mcp/outage-lab` workspace bottom-up: shared helpers, data loaders, one handler per tool, and finally the server wiring. Tests that go through the real protocol come after the wiring. The documentation section and the `power/add-a-witness` plugin come last, followed by a final check. Implementation language: TypeScript (strict, ES modules, Node 24 native type stripping, no build step for the server).

Each tool module exports a tool definition (name, argument schema, handler). Only `server.ts` registers them, in task 10.1, so no two tasks edit the same file in the same wave.

## Tasks

- [x] 1. Lint ignores the cache folder (housekeeping, first task)
  - [x] 1.1 Add `.cache/` to the ESLint and Prettier ignore lists
    - Add `".cache/**"` to the top-level `ignores` array in `eslint.config.ts`
    - Add a `.cache/` line to `.prettierignore`
    - _Requirements: 1.1, 1.2, 1.6_

  - [x]* 1.2 Write the self-cleaning lint-ignore check
    - Create `scripts/lint-ignores-cache.test.ts` (covered by the existing `scripts/**/*.test.ts` Vitest include)
    - Write a non-conforming file under `.cache/lint-ignore-check/`, run `eslint` and `prettier --check` on it with `execFileSync`, assert exit code 0 and that the file is not reported
    - Remove the file and the directory in a `finally` block
    - _Requirements: 1.3, 1.4, 1.5_

- [x] 2. Create the `mcp/outage-lab` workspace and shared helpers
  - [x] 2.1 Scaffold the workspace and register it in the root
    - Create `mcp/outage-lab/package.json` (`@flatline/outage-lab`, private, `type: module`, dependencies on `@flatline/adapters` and `@modelcontextprotocol/sdk`) and `mcp/outage-lab/tsconfig.json` extending `tsconfig.base.json` with a reference to `packages/adapters`
    - Add `mcp/outage-lab` to `workspaces` and the script `"mcp": "node mcp/outage-lab/src/main.ts"` in the root `package.json`, following the `fixtures:fetch` pattern
    - Add the project reference to the root `tsconfig.json` and the `mcp/*/src/**/*.test.ts` glob to the root Vitest `include`
    - Add `zod` (or the schema library the SDK already uses) as a dependency, run `npm install` to update the lockfile, and confirm `npm run typecheck` still passes
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.8, 10.9_

  - [x] 2.2 Implement repo root, diagnostics, errors, schemas and tool types
    - `repo-root.ts`: resolve the repository root by walking up from `import.meta.url`, with an override argument for tests
    - `diagnostics.ts`: write diagnostic text to standard error only
    - `errors.ts`: `ToolError` type, the builders `invalidEventId`, `invalidWitnessId`, `invalidZone`, `invalidWeekOffset`, `invalidArgument`, `tooManyBins`, `corruptFixture`, and `toRepoRelative()` so no absolute path appears in a message
    - `schemas.ts`: one argument schema per tool (`window` with `weekOffset` 0 to 3 and optional `firstBin` and `binCount`)
    - `tool-types.ts`: the `ToolDefinition` type, the status answer types (`NotBuiltYet`, `FixturesAbsent`, `NoReference`, `NoEngineValue`) and the `Fact` envelope
    - _Requirements: 2.5, 2.6, 2.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.9_

  - [x]* 2.3 Write unit tests for errors and path handling
    - Pin the exact wording of each error builder
    - Check that `toRepoRelative()` never returns an absolute path and that diagnostics never write to standard output
    - _Requirements: 2.7, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.9_

- [x] 3. Implement the reference data loaders
  - [x] 3.1 Implement events, registry view, fixtures and week helpers
    - `events.ts`: load and cache `reference/events.json` as a typed list; expose onset as epoch seconds and ISO 8601
    - `registry-view.ts`: re-export `WITNESS_REGISTRY` and `findEntry` from `@flatline/adapters`; do not keep a second list of witnesses
    - `fixtures.ts`: path helpers and `existsSync` checks for each fixture shape in `fixtures/README.md`, plus `fixturesPresent(witnessId, eventId, zone)` and the Zones and witnesses with fixtures per Event
    - `week.ts`: map Week_Offset to the file suffix (`""`, `.minus1w`, `.minus2w`, `.minus3w`) and to the Window start shift of K × 7 days
    - _Requirements: 3.1, 3.2, 3.4, 3.5, 4.8, 5.1, 5.2_

  - [x] 3.2 Implement METHOD.md sections and the tolerance helper
    - `method-sections.ts`: split `reference/METHOD.md` once on `^## ` headings into `{ title, body }` records and cache the result
    - `tolerance.ts`: the shared `toleranceFor(kind)` helper, 0 for counts, window starts and lists and 0.02 for ratios, used by both `target` and `compare`
    - _Requirements: 6.2, 6.4, 7.2, 7.3_

  - [x]* 3.3 Write unit tests for the loaders
    - Check the `iberia` event onset, the week suffix mapping, `fixturesPresent` for a present and an absent case, and that the METHOD.md sections are found by title
    - Check that `toleranceFor` returns 0 and 0.02 for the right kinds
    - _Requirements: 3.1, 3.2, 4.8, 6.2, 6.4_

- [x] 4. Implement the server core
  - [x] 4.1 Implement the server factory, entry point and in-memory harness
    - `server.ts`: `createServer(repoRoot)` with a single `registerTool` helper that validates arguments against the tool schema before any file read, catches every thrown error, and returns a tool result with `isError: true`; the process never exits on a failed call
    - `main.ts`: connect the server to `StdioServerTransport`, keep standard output for protocol messages only
    - `test-support/harness.ts`: connect an SDK `Client` and the server with the in-memory linked transport pair
    - _Requirements: 2.4, 2.7, 9.1, 9.6, 9.8, 10.1_

  - [x]* 4.2 Write unit tests for the server core
    - Register a dummy tool that throws and one with a bad argument type; assert `isError: true`, a message naming the argument, and that the next call still works
    - _Requirements: 9.6, 9.8_

- [x] 5. Implement the listing tools
  - [x] 5.1 Implement `list_events` and `list_witnesses`
    - `list-tools.ts`: `list_events` returns each Event with id, ISO 8601 onset, affected countries, and the Zones and witnesses whose fixtures are present
    - `list_witnesses` returns id, kind, family, maximum age, storable flag and credit line from the registry, and `fixtures: "present" | "absent"` for each Non_Storable_Witness
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x]* 5.2 Write tests for the listing tools
    - Through the in-memory transport: `iberia` appears with onset, countries and `ripe-atlas` fixtures; all seven registry ids appear; `ioda` and `ripestat` carry a fixtures flag that matches the files found locally
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 10.2_

- [x] 6. Implement the `window` tool
  - [x] 6.1 Implement Bin layout and payload reduction
    - `bin.ts`: lay out the 96 five-minute Bins of the Window, slice by `firstBin` and `binCount`, and reject a request over 96 with `tooManyBins`
    - Reduce `ripe-atlas`, `sensor-community` and `wspr` payloads to `{ expected, reporting, silent }` per Bin, tracking each device across the whole Window so a probe that disconnects several times counts once, following `reference/METHOD.md`
    - Reduce `ioda`, `ripestat`, `energy-charts` and `ree` payloads to one `value` per Bin, starting every Bin at `null` so an unpublished Bin is missing and never zero
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.10_

  - [x] 6.2 Implement the `window` handler
    - `window-tool.ts`: resolve Event, witness and Zone (errors 9.2 to 9.4), apply the Week_Offset suffix and the Window shift, gate `ioda` and `ripestat` on `fixturesPresent` and answer `status: "fixtures-absent"` naming `npm run fixtures:fetch`
    - Strip device identifiers, call signs, addresses and coordinates from every Bin, and map corrupt or unexpected fixture files to `corruptFixture` with a repository-relative path
    - Attach the Fact fields `sourceId`, `unit`, `observedAt`, `retrievedAt`, `certainty: "measured"` and the registry credit line verbatim, once per answer
    - _Requirements: 4.1, 4.8, 4.9, 4.11, 5.1, 5.2, 5.3, 5.4, 9.2, 9.3, 9.4, 9.5, 9.7_

  - [x]* 6.3 Write property test for the Bin limit
    - **Property 2: A `window` answer never exceeds 96 bins, and an over-limit request is rejected by name**
    - In `window.property.test.ts`, tagged `Feature: outage-lab, Property 2`, at least 100 runs through the in-memory transport
    - **Validates: Requirements 4.2, 4.3, 4.4, 10.6**

  - [x]* 6.4 Write unit tests for `window`
    - `{ event: "iberia", zone: "ES", witness: "ripe-atlas", weekOffset: 0 }` against the committed fixtures, cross-checked loosely with `reference/expected.json`
    - A `weekOffset` of 1 selects the `minus1w` files and shifts the Window start by 7 days; a `level` Bin with no published value is `null`; the answer carries the credit line and `certainty: "measured"`
    - Skip tests that need `ioda` or `ripestat` payloads with a message that says the payloads are absent
    - _Requirements: 4.1, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 5.5, 10.2_

- [x] 7. Implement the `target` tool
  - [x] 7.1 Implement the `target` handler
    - `target-tool.ts`: look up the Event in `expected.json`, `iberia-witnesses.json` and `earlier-weeks.json`, return the values with `certainty: "reference"`, the source file name, the tolerance from `toleranceFor`, and the matching METHOD.md section with its title
    - Filter to one statistic when the caller supplies a name
    - Answer `status: "no-reference"` with the Events and statistics that have values; never write under `reference/`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_

  - [x]* 7.2 Write unit tests for `target`
    - `{ event: "iberia" }` returns the `ES` and `PT` blocks with `certainty: "reference"` and a section title; a statistic filter narrows the answer; an unknown statistic returns `no-reference` with the valid lists
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 10.2_

- [x] 8. Implement the `compare` tool
  - [x] 8.1 Implement the `compare` handler
    - `compare-tool.ts`: `loadEngineStatistics()` with a dynamic `import("@flatline/engine")` inside try/catch, looking for the function `engineStatisticsFor(eventId, statistic)`; no static import and no import from `apps/` or `scripts/`
    - Answer `status: "not-built-yet"` with no error flag when the export is missing, and `status: "no-engine-value"` when it returns `undefined`
    - Return both values, the absolute difference, the tolerance and `pass`; `pass` is true only when the difference is within the tolerance, or the values are equal for counts, window starts and lists; a non-finite number gives `pass: false` and a reason
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_

  - [x]* 8.2 Write property test for the `pass` flag
    - **Property 3: `compare`'s `pass` flag agrees exactly with the tolerance rule**
    - In `compare.property.test.ts`, tagged `Feature: outage-lab, Property 3`, at least 100 runs; inject a fake engine export through the harness
    - **Validates: Requirements 7.1, 7.2, 7.3, 10.7**

  - [x]* 8.3 Write unit tests for `compare`
    - `{ event: "iberia", statistic: "peakShare" }` against the real, unbuilt engine returns `not-built-yet` with no error flag
    - With a fake engine: `no-engine-value`, a non-finite value, a list mismatch, and a ratio inside and outside 0.02
    - _Requirements: 7.4, 7.5, 7.7, 10.2, 10.3_

- [x] 9. Implement the `scoreboard` tool
  - [x] 9.1 Implement the `scoreboard` handler
    - `scoreboard-tool.ts`: check `existsSync` on `validation/scoreboard.json` first and answer `not-built-yet` when absent
    - When present with a top-level `headline` key, return its value exactly as it is (`status: "ok"`); when present without that key, return the file's top-level keys with `status: "no-headline"` as a normal answer; declare no other field of the file
    - Map invalid JSON or a non-object top-level value to an error naming `validation/scoreboard.json` and the reason; never create or edit the file
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x]* 9.2 Write unit tests for `scoreboard`
    - Absent: against the real repository (file absent) the answer is `not-built-yet`
    - Headline present: against a temporary root whose file has a `headline` key with arbitrary content, the answer is `ok` and the headline deep-equals the file's value
    - No headline: against a temporary root whose file has no `headline` key, the answer is `no-headline` with the top-level keys and `isError` false
    - A file that is not valid JSON returns an error naming `validation/scoreboard.json`; in every case the file is not modified
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 10.2, 10.3_

- [x] 10. Wire the tools into the server
  - [x] 10.1 Register the six tools in `server.ts`
    - Register `list_events`, `list_witnesses`, `window`, `target`, `compare` and `scoreboard` through the `registerTool` helper, and confirm `npm run mcp` starts and `npm run typecheck` passes
    - _Requirements: 2.3, 2.4, 3.5, 9.1, 9.8_

  - [x] 10.2 Add the filtered-repository test helper
    - `test-support/fixture-repo.ts`: build a temporary copy of the repository tree with selected fixture folders removed (for example `fixtures/ioda/` reduced to `README.md`), or with the engine export and `validation/scoreboard.json` absent, and clean it up after use
    - _Requirements: 10.4, 10.8_

  - [x]* 10.3 Write per-tool protocol tests
    - `server.test.ts`: one example per tool through the in-memory client, the `not-built-yet` answers of `compare` and `scoreboard`, the `ok` and `no-headline` answers of `scoreboard` on a temporary root, and `fixtures-absent` for `window` on `ioda` using the filtered-repository helper
    - Check the Event, witness, Zone and Week_Offset error messages end to end
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 10.1, 10.2, 10.3, 10.4, 10.8_

  - [x]* 10.4 Write property test for tool calls never throwing
    - **Property 1: No tool call ever throws or rejects**
    - In `server.property.test.ts`, tagged `Feature: outage-lab, Property 1`, at least 100 runs; arbitrary event, zone and witness text and argument shapes for all six tools
    - **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.8, 10.5**

  - [x]* 10.5 Write a leak scan test
    - Scan every answer of the six tools for the repository absolute path, and every `window` answer for device identifiers, call signs and coordinates
    - _Requirements: 4.11, 9.9_

- [x] 11. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 12. Document the MCP in `docs/KIRO.md`
  - [x] 12.1 Write the generator for the "MCP" section
    - Create `scripts/mcp-docs.ts` and the root script `mcp:docs`; it starts the server in memory, runs one call per tool on the repository data, and renders a section titled "MCP" between marker comments with the purpose, one example per tool (arguments and answer; the `scoreboard` example shows whichever of `not-built-yet`, `ok` or `no-headline` the repository's file state produces, with any headline copied from the tool output and never typed) and the contents of `.kiro/settings/mcp.json`
    - Figures come from the tool output only; the script does not write `.kiro/settings/mcp.json`
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x] 12.2 Generate the section into `docs/KIRO.md`
    - Run `npm run mcp:docs` so the section is written to `docs/KIRO.md`, with a header line naming the script and its inputs
    - _Requirements: 11.1, 11.2, 11.3, 11.4_

  - [x]* 12.3 Write a test that the documented section is current
    - Re-run the generator in memory and assert the "MCP" section of `docs/KIRO.md` matches its output
    - _Requirements: 11.2, 11.4_

- [x] 13. Create the `power/add-a-witness` plugin
  - [x] 13.1 Write `plugin.json` and `mcp.json`
    - `plugin.json` with `name: "add-a-witness"` and the keywords `witness`, `adapter`, `data source`, `fixtures`, `registry`
    - `mcp.json` that starts Outage Lab with `npm run mcp`
    - _Requirements: 12.1, 12.3, 12.13, 12.14_

  - [x] 13.2 Write `skills/add-a-witness/SKILL.md`
    - Read `.kiro/agents/witness-builder.md` first and mirror its procedure
    - Front matter with the skill name and when to use it; the six steps in the required order; stop and report when `docs/SOURCES.md` has no row for the source; use `window`, `target` and `compare`; one adapter folder, fixtures, contract test and registry entry and nothing else; never invent a payload and present it as recorded; end with `npm run lint`, `npm run typecheck`, `npm test` and a report of what failed
    - _Requirements: 12.2, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.13, 12.14_

  - [x] 13.3 Write the reference file in the skill folder
    - Read the adapter error type and the codes used in `packages/adapters/src` first
    - Describe the device, level and heartbeat payload shapes, each with its input form and the `Observation` it produces, and list every adapter error code with its meaning
    - _Requirements: 12.4, 12.11, 12.12, 12.13, 12.14_

  - [x]* 13.4 Write the power checks
    - Create `scripts/power-add-a-witness.test.ts`: parse `plugin.json` and check the name and five keywords; check `SKILL.md` exists, has front matter and mentions the six steps in order; check `mcp.json` names Outage Lab
    - Check that the reference file names every error code of the adapter error type, or, when no code list exists, the codes used in `packages/adapters/src`
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_

- [x] 14. Final checkpoint - Ensure all tests pass
  - Run `npm run lint`, `npm run typecheck` and `npm test`, and ensure all pass, ask the user if questions arise.
  - In the final report print the exact contents of `.kiro/settings/mcp.json` for the maintainer to create; do not write the file.
  - _Requirements: 2.8, 10.9, 11.5, 11.6_

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Task 1 is the housekeeping change and must stay first
- Each task references specific requirements for traceability
- Property tests validate the three universal properties of the design; unit tests validate examples and error wording
- `compare` and `scoreboard` answer `not-built-yet` today; they start working when the engine exports `engineStatisticsFor` and `npm run validate` writes `validation/scoreboard.json`
- Do not write `.kiro/settings/mcp.json`; the final report prints its contents

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["2.3", "3.1", "3.2"] },
    { "id": 4, "tasks": ["3.3", "4.1", "5.1", "6.1", "7.1", "8.1", "9.1"] },
    { "id": 5, "tasks": ["4.2", "6.2"] },
    { "id": 6, "tasks": ["10.1", "10.2"] },
    { "id": 7, "tasks": ["5.2", "6.3", "6.4", "7.2", "8.2", "8.3", "9.2", "10.3", "10.4", "10.5"] },
    { "id": 8, "tasks": ["11"] },
    { "id": 9, "tasks": ["12.1", "13.1", "13.2", "13.3"] },
    { "id": 10, "tasks": ["12.2", "13.4"] },
    { "id": 11, "tasks": ["12.3"] },
    { "id": 12, "tasks": ["14"] }
  ]
}
```
