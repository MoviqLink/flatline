# Implementation Plan: Live Reading

## Overview

Language: TypeScript (strict, ES modules, Node 24), as in the design. The plan follows the dependency order of the design: shared types and validator first, then the pure `scripts/live/` modules, then fetching and file writing, then lite pages, the Worker proxy, the MCP endpoint, the workflow, the web loaders, the docs, and a last full check.

Every property test is a required sub-task. Each property sits in its own sub-task, runs at least 100 iterations with fast-check, and carries the tag `Feature: live-reading, Property N: <text>`. No file may exceed 150 lines; split a module when it would. `packages/engine`, `packages/adapters`, `packages/compact`, `reference/`, `validation/`, `catalog/` and the settings file are never edited (Requirement 11.2). Nothing is fetched from the network in tests: they use stubbed `fetch` and recorded observations.

## Tasks

- [x] 1. Catalog types: kind "live" and the StateFile type and validator
  - [x] 1.1 Extend `BundleKind` and add `StateFile`
    - Files: `packages/catalog-types/src/types.ts`, `packages/catalog-types/src/validate.ts`, `packages/catalog-types/src/index.ts` (add `validate-state.ts` if `validate.ts` would pass 150 lines)
    - Add `"live"` to `BundleKind` and the optional `liveMark?: true` to `ReplayBundle`
    - `validateReplayBundle` rejects a live bundle without the mark, or with a verified account other than `no-precise-source`, or with a real assumed onset; it rejects a non-live bundle that carries the mark
    - Add `StateFile`, `StateZone`, `GridZone`, `DeviceFamily`, `SourceStatus` and `validateStateFile` (a missing or mistyped part is rejected and named), and export them
    - Run: `npx vitest run packages/catalog-types`
    - _Requirements: 2.1, 2.2, 2.3, 10.1_

  - [x] 1.2 Write property test for the live mark
    - File: `packages/catalog-types/src/validate.property.test.ts`
    - **Property 3: Live mark is exactly the live kind**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4**
    - Run: `npx vitest run packages/catalog-types/src/validate.property.test.ts`

  - [x] 1.3 Write property test for the StateFile validator
    - File: `packages/catalog-types/src/validate.property.test.ts` (same file, new `describe`)
    - **Property 16: StateFile validator accept/reject matches its shape**
    - **Validates: Requirements 10.1**
    - Run: `npx vitest run packages/catalog-types/src/validate.property.test.ts`

- [x] 2. Pure Snapshot modules in `scripts/live/`
  - [x] 2.1 Implement the window and the Watch_List
    - Files: `scripts/live/fetch-window.ts`, `scripts/live/watch-list.ts`, `scripts/live/zones.json`
    - Window of 96 bins of 300 s ending at the last multiple of 300 not after `now`; `now` is an argument
    - Watch_List returns `{ ok: false, error }` naming the limit of 30 when it holds more than 30 zones
    - Run: `npx vitest run scripts/live/fetch-window scripts/live/watch-list`
    - _Requirements: 1.1, 1.2, 1.4, 1.5_

  - [x] 2.2 Write property test for the window
    - File: `scripts/live/fetch-window.property.test.ts`
    - **Property 1: Window is 96 bins of 300 s ending at the Last_Bin**
    - **Validates: Requirements 1.1**
    - Run: `npx vitest run scripts/live/fetch-window.property.test.ts`

  - [x] 2.3 Write property test for the Watch_List size gate
    - File: `scripts/live/watch-list.property.test.ts`
    - **Property 2: Watch_List size gate**
    - **Validates: Requirements 1.4, 1.5**
    - Run: `npx vitest run scripts/live/watch-list.property.test.ts`

  - [x] 2.4 Implement observations, build input and No_Reading
    - Files: `scripts/live/to-observations.ts`, `scripts/live/to-build-input.ts`, `scripts/live/no-reading.ts`
    - `to-observations` turns source results into observations using `packages/adapters` parsers; `to-build-input` builds a `BuildInput` of kind "live" with `missingWitnesses` and the `no-precise-source` account; `no-reading` overrides a zone whose supporting families are all missing to `no_reading`
    - A zone with data from one block never reaches "confirmed" (engine behaviour; assert it in a unit test)
    - Run: `npx vitest run scripts/live/to-observations scripts/live/to-build-input scripts/live/no-reading`
    - _Requirements: 1.1, 2.1, 3.2, 3.4, 11.5_

  - [x] 2.5 Write property test for missing witnesses
    - File: `scripts/live/no-reading.property.test.ts`
    - **Property 4: Missing witnesses never produce a normal reading**
    - **Validates: Requirements 3.2, 3.4, 3.5**
    - Run: `npx vitest run scripts/live/no-reading.property.test.ts`

  - [x] 2.6 Implement the state projection and the Answer_Lines
    - Files: `scripts/live/to-state.ts`, `scripts/live/lines.ts` (split `to-state.ts` into `to-state-grid.ts` and `to-state-devices.ts` if needed to stay under 150 lines)
    - `to-state` builds `reading`, `zones`, `grid` (a `GridZone` or `{ noOperatorFeed: true }`), `devices` and `sources` with verbatim credit lines from `docs/SOURCES.md`; every figure is a `Fact`; it never states a return time
    - `lines` makes long and short lines with `encodeLine` from `packages/compact`
    - Run: `npx vitest run scripts/live/to-state scripts/live/lines`
    - _Requirements: 4.4, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.9_

  - [x] 2.7 Write property test for the line round trip
    - File: `scripts/live/lines.property.test.ts`
    - **Property 5: Line file round trip**
    - **Validates: Requirements 4.4**
    - Run: `npx vitest run scripts/live/lines.property.test.ts`

  - [x] 2.8 Write property test for the zone projection
    - File: `scripts/live/to-state.property.test.ts`
    - **Property 6: State file zone entries are a lossless, well-typed projection**
    - **Validates: Requirements 5.2**
    - Run: `npx vitest run scripts/live/to-state.property.test.ts`

  - [x] 2.9 Write property test for the grid part
    - File: `scripts/live/to-state.property.test.ts` (same file, new `describe`)
    - **Property 7: Grid part always resolves one of two explicit shapes**
    - **Validates: Requirements 5.3**
    - Run: `npx vitest run scripts/live/to-state.property.test.ts`

  - [x] 2.10 Write property test for device counts
    - File: `scripts/live/to-state.property.test.ts` (same file, new `describe`)
    - **Property 8: Device counts aggregate consistently**
    - **Validates: Requirements 5.4**
    - Run: `npx vitest run scripts/live/to-state.property.test.ts`

  - [x] 2.11 Implement the no-raw check
    - File: `scripts/live/no-raw.ts` (a small registry table of Restricted_Value tags; follows `scripts/build-catalog/no-raw.property.test.ts`)
    - Returns the offending path when a serialised write set contains a restricted value
    - Run: `npx vitest run scripts/live/no-raw`
    - _Requirements: 5.7, 5.8_

  - [x] 2.12 Write property test for restricted values
    - File: `scripts/live/no-raw.property.test.ts`
    - **Property 9: No restricted value ever reaches a written file**
    - **Validates: Requirements 5.7, 5.8**
    - Run: `npx vitest run scripts/live/no-raw.property.test.ts`

- [x] 3. Fetching sources
  - [x] 3.1 Implement the source fetchers
    - Files: `scripts/live/fetch-sources.ts` (split into one file per family under `scripts/live/sources/` if over 150 lines)
    - One function per family: RIPE Atlas, IODA, RIPEstat, Sensor.Community, WSPR, energy-charts, Red Eléctrica. Each takes `fetch` and `timeoutMs` as arguments, reuses the fetcher shape of `scripts/fixtures-fetch/run.ts`, and uses only endpoints listed in `docs/SOURCES.md`
    - A timeout or failure returns `{ ok: false, missing: true, lastSeenAt }` and never throws; no value is carried from an earlier Snapshot
    - Run: `npx vitest run scripts/live/fetch-sources`
    - _Requirements: 3.1, 3.2, 3.3_

  - [x] 3.2 Write unit tests for the fetchers with a stubbed `fetch`
    - File: `scripts/live/fetch-sources.test.ts`
    - Cover success, timeout, non-2xx and network error per family, and that no request goes to a host outside `docs/SOURCES.md`
    - Run: `npx vitest run scripts/live/fetch-sources.test.ts`
    - _Requirements: 3.1, 3.2, 3.3_

- [x] 4. Writer, `main.ts`, npm script and `.gitignore`
  - [x] 4.1 Implement the writer
    - File: `scripts/live/write-reading.ts` (the only file that uses `fs`)
    - Writes `live/state.json`, `api/v1/state.json`, `api/v1/line/<ZONE>.txt`, `api/v1/line/<ZONE>.short.txt` under `live-out/` from strings already computed
    - Run: `npx vitest run scripts/live/write-reading`
    - _Requirements: 4.1_

  - [x] 4.2 Wire `main.ts`, the npm script and `.gitignore`
    - Files: `scripts/live/main.ts` (the only file that reads the clock), `package.json` (add `"live:snapshot": "node scripts/live/main.ts"`), `.gitignore` (add `live-out/`)
    - Chain: fetch, observations, build input, `buildBundle`, state, lines, no-raw check, write. On a Watch_List error, a `buildBundle` error or a restricted value, print the error, exit non-zero and write nothing
    - Run: `npx vitest run scripts/live/main`
    - _Requirements: 1.2, 4.2, 4.3, 5.7_

  - [x] 4.3 Write tests for writer, determinism and repository entries
    - File: `scripts/live/main.test.ts`
    - Writer test in a temporary directory: the four file groups exist at the fixed paths (4.1); same observations and same `now` give byte-identical files (1.3); `.gitignore` lists `live-out/` and `package.json` defines `live:snapshot` (4.2, 4.3); a failing source still writes a Reading naming the Missing_Witness (3.2); a run with an over-limit Watch_List writes nothing (1.5)
    - Run: `npx vitest run scripts/live/main.test.ts`
    - _Requirements: 1.3, 1.5, 3.2, 4.1, 4.2, 4.3_

- [x] 5. Lite pages
  - [x] 5.1 Implement the lite pages
    - File: `scripts/live/lite-pages.ts`
    - `lite/index.html` lists zones above "none" first, then the rest as a compact list with links; `lite/<ZONE>.html` shows level word, probability, dark share, since when, witnesses, reading time in UTC, the sentence "If this time is more than 45 minutes old, the reading is stale." and the long line; a No_Reading zone reads "no reading"
    - Inline CSS only, colours #070A10, #ECF0F4, #FFB05C, #FF5C3C, system fonts, no script, no external resource, 320 px wide, under 15,000 bytes
    - Run: `npx vitest run scripts/live/lite-pages`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.7_

  - [x] 5.2 Write property test for page size and content limits
    - File: `scripts/live/lite-pages.property.test.ts`
    - **Property 10: Lite pages are bounded, script-free, and complete**
    - **Validates: Requirements 6.1, 6.3, 6.4, 6.8**
    - Run: `npx vitest run scripts/live/lite-pages.property.test.ts`

  - [x] 5.3 Write property test for page fields and wording
    - File: `scripts/live/lite-pages.property.test.ts` (same file, new `describe`)
    - **Property 11: Lite page fields are present and correctly worded**
    - **Validates: Requirements 6.2, 6.5, 6.7**
    - Run: `npx vitest run scripts/live/lite-pages.property.test.ts`

  - [x] 5.4 Wire lite pages into `main.ts` and test the refresh tag
    - Files: `scripts/live/main.ts`, `scripts/live/write-reading.ts` (add `lite/*` to the write set and to the no-raw scan), `scripts/live/lite-pages.test.ts`
    - Meta refresh of 300 s only when the refresh option is enabled; the example test parses the page and checks the tag
    - Run: `npx vitest run scripts/live/lite-pages.test.ts scripts/live/main.test.ts`
    - _Requirements: 4.1, 5.7, 6.6_

- [x] 6. Worker: static site and Origin proxy
  - [x] 6.1 Replace the stub
    - Files: `apps/worker/src/index.ts`, `apps/worker/wrangler.toml` (name `flatline-observatory`, static assets from the `apps/web` build with SPA fallback, variable `LIVE_ORIGIN`, no cron, no storage, no secret), `apps/worker/package.json` if a script changes
    - Paths starting `/live/`, `/api/`, `/lite` are fetched from `LIVE_ORIGIN`, returned with the content type, `access-control-allow-origin: *` and a 60 s `cache-control`; an empty `LIVE_ORIGIN`, a thrown fetch or a non-2xx answer gives a 503 with one plain sentence
    - Run: `npx vitest run apps/worker`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 6.2 Write property test for the proxy
    - File: `apps/worker/src/index.property.test.ts`
    - **Property 12: Worker proxy forwards matching paths and fails closed**
    - **Validates: Requirements 7.3, 7.4**
    - Run: `npx vitest run apps/worker/src/index.property.test.ts`

  - [x] 6.3 Write unit tests for configuration and assets
    - File: `apps/worker/src/index.test.ts`
    - Check the `wrangler.toml` name, that it has no cron, storage binding or secret, the SPA fallback for an unknown path, and that tests call the exported handler with a fake Origin without running wrangler
    - Run: `npx vitest run apps/worker/src/index.test.ts`
    - _Requirements: 7.1, 7.2, 7.5, 7.6_

- [x] 7. MCP endpoint
  - [x] 7.1 Implement the hand-written JSON-RPC handler
    - Files: `apps/worker/src/mcp/handler.ts`, `apps/worker/src/mcp/tools.ts`, `apps/worker/src/index.ts` (route `/mcp`)
    - POST only, no session, 405 for any other method; `initialize` returns protocol version `2025-11-25`; `tools/list` and `tools/call` serve `list_zones`, `get_zone`, `get_line`, `list_blackouts`, `get_scoreboard` from the files the proxy fetches; every result carries `generatedAt` and a staleness flag (older than 45 minutes); a malformed body gives a JSON-RPC error object; no model call, no storage
    - Run: `npx vitest run apps/worker/src/mcp`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x] 7.2 Write property test for non-POST methods
    - File: `apps/worker/src/mcp/handler.property.test.ts`
    - **Property 13: MCP endpoint rejects non-POST methods**
    - **Validates: Requirements 8.1**
    - Run: `npx vitest run apps/worker/src/mcp/handler.property.test.ts`

  - [x] 7.3 Write property test for reading time and staleness
    - File: `apps/worker/src/mcp/handler.property.test.ts` (same file, new `describe`)
    - **Property 14: MCP results always carry reading time and staleness**
    - **Validates: Requirements 8.4**
    - Run: `npx vitest run apps/worker/src/mcp/handler.property.test.ts`

  - [x] 7.4 Write property test for zone tool fidelity
    - File: `apps/worker/src/mcp/handler.property.test.ts` (same file, new `describe`)
    - **Property 15: MCP zone tools return exactly the file content**
    - **Validates: Requirements 8.6**
    - Run: `npx vitest run apps/worker/src/mcp/handler.property.test.ts`

  - [x] 7.5 Write unit tests for the JSON-RPC shapes
    - File: `apps/worker/src/mcp/handler.test.ts`
    - Cover `initialize`, `tools/list` (the five tool names), `tools/call` for each tool, malformed JSON, unknown method and unknown tool
    - Run: `npx vitest run apps/worker/src/mcp/handler.test.ts`
    - _Requirements: 8.2, 8.3, 8.5_

- [x] 8. Scheduled workflow
  - [x] 8.1 Write the workflow
    - File: `.github/workflows/live-reading.yml`
    - Cron every 15 minutes plus `workflow_dispatch`; install, run `npm run live:snapshot`, publish `live-out/` as the only commit of branch `live`; permissions allow writing the `live` branch only and never the default branch
    - Run: `npx vitest run scripts/live/workflow`
    - _Requirements: 9.1, 9.2, 9.3_

  - [x] 8.2 Write a test that parses the workflow
    - File: `scripts/live/workflow.test.ts`
    - Check the cron expression, `workflow_dispatch`, the snapshot step, the target branch `live`, and that no step pushes to the default branch
    - Run: `npx vitest run scripts/live/workflow.test.ts`
    - _Requirements: 9.1, 9.2, 9.3_

- [x] 9. Web loaders
  - [x] 9.1 Add the two state loaders
    - File: `apps/web/src/data/loaders.ts`
    - Export `LIVE_STATE_URL`, `API_STATE_URL`, `LoadStateResult`, `loadLiveState`, `loadApiState` built on the existing `load()` and `validateStateFile`; return `"absent"` for a 404, `"unreachable"` for a network failure, `"stale"` when `now - generatedAt` exceeds 45 minutes; no page or component changes
    - Run: `npx vitest run apps/web/src/data`
    - _Requirements: 10.2, 10.3_

  - [x] 9.2 Write property test for the loaders
    - File: `apps/web/src/data/loaders.property.test.ts`
    - **Property 17: Live-state loaders classify every fetch outcome**
    - **Validates: Requirements 10.2**
    - Run: `npx vitest run apps/web/src/data/loaders.property.test.ts`

- [x] 10. Documentation and steering
  - [x] 10.1 Write `docs/API.md`
    - File: `docs/API.md`
    - Document the State_File with one example (generated from a test fixture, not typed by hand), the Line_Files, the lite pages, the MCP address and a client configuration to copy, and a statement that the MCP handler is hand-written because the SDK's HTTP transport does not run in a Worker
    - _Requirements: 5.10, 8.2, 8.7_

  - [x] 10.2 Update `.kiro/steering/tech.md`
    - File: `.kiro/steering/tech.md`
    - Rewrite the `apps/worker` and Storage paragraphs: scheduled snapshot, the files, the Worker serving them and answering agents, no cron in the Worker, no database; keep the free-plan budget section unchanged
    - _Requirements: 11.1_

  - [x] 10.3 Write the docs and limits test
    - File: `scripts/live/docs-sync.test.ts`
    - The State_File example in `docs/API.md` passes `validateStateFile`; the MCP address and the five tool names appear; `tech.md` still has the budget section; every file under `scripts/live/` and `apps/worker/src/` has at most 150 lines; no other company's product name appears in the new pages or files
    - Run: `npx vitest run scripts/live/docs-sync.test.ts`
    - _Requirements: 5.10, 8.7, 11.1, 11.3, 11.4_

- [x] 11. Final full check
  - Run, from the repository root, the scripts defined in the root `package.json`: lint, typecheck, `npm test`, the web tests (`apps/web`), and `npm run build` (which builds the web app). Fix every failure in the code from this spec; do not edit `packages/engine`, `packages/adapters`, `packages/compact`, `reference/`, `validation/`, `catalog/` or the settings file. Check with `git status` that none of them changed and that `live-out/` is not tracked.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.3, 3.5, 5.8, 6.8, 7.6, 10.3, 11.2, 11.3_

## Notes

- All tests are required, including every property test; none is optional.
- Each task references the granular requirements it covers.
- Property tests validate the 17 properties of the design; unit tests cover the examples and edge cases.
- Nothing is deployed and no network is used. Wrangler and the MCP SDK are never run by tests.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "6.1", "8.1", "9.1"] },
    { "id": 2, "tasks": ["1.3", "2.2", "2.3", "2.4", "6.2", "6.3", "8.2", "9.2"] },
    { "id": 3, "tasks": ["2.5", "2.6", "2.11", "3.1", "4.1", "7.1"] },
    { "id": 4, "tasks": ["2.7", "2.8", "2.12", "3.2", "4.2", "5.1", "7.2", "7.5"] },
    { "id": 5, "tasks": ["2.9", "5.2", "5.4", "7.3"] },
    { "id": 6, "tasks": ["2.10", "4.3", "5.3", "7.4"] },
    { "id": 7, "tasks": ["10.1", "10.2"] },
    { "id": 8, "tasks": ["10.3"] },
    { "id": 9, "tasks": ["11"] }
  ]
}
```
