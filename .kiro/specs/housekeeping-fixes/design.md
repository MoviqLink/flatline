# Housekeeping Fixes Bugfix Design

## Overview

Nine independent defects were found in the repository. This design fixes each with the smallest change that satisfies its clause of `bugfix.md`, and gives each its own test. The nine fixes are independent: none imports another, and they are ordered 1 to 9 as in `bugfix.md` and as the tasks will be.

| # | Defect | Fix in one line |
| --- | --- | --- |
| 1 | `npm test` fails without `dist/` | Alias every `./dist/` workspace to its `src/index.ts` in `vitest.config.ts`; build the two packages the child-process test needs |
| 2 | Radio gateway `--api` asks for a path nothing serves | Read `<url>/api/v1/state.json` and relay its published lines |
| 3 | Session brief prints no scoreboard summary | Read the object headline |
| 4 | `npm run validate` is not reproducible | Take `retrievedAt` from a committed retrieval record, move clock values to the console |
| 5 | README scoreboard block typed by hand | `npm run validate` rewrites it from `validation/scoreboard.json` |
| 6 | MCP `list_zones` and `get_zone` answer too much | A short form by default, the old form with `full: true` |
| 7 | Done tasks and one sentence are not marked | Edit the two task lists and the NODE.md generator |
| 8 | `LIVE_ORIGIN` is empty | Set it in `wrangler.toml` |
| 9 | Three wrong wordings in the control panel | Cut the placeholder, print reason words, drop the comma separator |

Untouched on purpose (from `bugfix.md`): the `--at 2025-02-30` date handling, the Outage Lab oddities, the `.PRV` of replay lines, `apps/web` beyond the three files of defect 9, `apps/worker` beyond `src/mcp` and `wrangler.toml`, `scripts/live` beyond `npm run live:docs`, `packages/engine`, the weight of `catalog/`, `reference/`, `fixtures/`, `.kiro/steering/`, `docs/SOURCES.md` and `LICENSE`.

## Glossary

- **Bug_Condition (C)**: `isBugCondition(X)` in `bugfix.md`: a disjunction of nine scenario kinds, one per defect.
- **Property (P)**: The behavior of clauses 2.1 to 2.15 for every X with C(X).
- **Preservation**: Behavior of clauses 3.1 to 3.9 for every X without C(X).
- **F / F'**: The code before and after the fix.
- **State file**: `api/v1/state.json`, typed `StateFile` in `packages/catalog-types/src/state-types.ts`. It holds `reading`, `zones` (each with `level`, `since`, `line`, `lineShort`), `grid`, `devices` and `sources`.
- **Lookup**: The interface of `packages/compact/src/lookup.ts` that the answerer reads (`resultFor`, `openZones`, `creditLinesFor`).
- **Retrieval record**: A committed file giving, per fixture source, the UTC time the payloads were retrieved. It replaces the clock as the `retrievedAt` of a scoreboard Fact.
- **Generated doc**: A file under `docs/` written by a script. It is changed through its generator and regenerated, never edited by hand.

## Bug Details

### Bug Condition

The bug manifests in one of nine independent scenarios. For each, the cause is named in `bugfix.md` clauses 1.1 to 1.15.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type Scenario
  OUTPUT: boolean

  RETURN (X.kind = "test-run" AND NOT dist_present(X) AND X.package IN {catalog-types, adapters, compact})
      OR (X.kind = "radio-api-query" AND X.mode = "--api")
      OR (X.kind = "session-brief" AND is_object(X.scoreboard.headline))
      OR (X.kind = "validate-run" AND X.tree_unchanged AND X.clock differs from previous run)
      OR (X.kind = "readme-scoreboard-block")
      OR (X.kind = "mcp-call" AND X.tool IN {list_zones, get_zone} AND NOT X.full)
      OR (X.kind = "task-list" AND X.file IN {field-kit/tasks.md, detection-engine/tasks.md} AND X.item_done AND NOT X.marked)
      OR (X.kind = "node-doc" AND X.text = "the Worker and its sentinel intake are not built either")
      OR (X.kind = "deployment" AND X.LIVE_ORIGIN = "")
      OR (X.kind = "control-panel-text" AND X.case IN {registry-credit-with-placeholder, magnitude-reason-code, family-counter-comma})
END FUNCTION
```

### Examples

- 1: `npx tsc -b --clean && npm test` fails 46 of 214 files with "Failed to resolve entry for package"; expected 215 files and 1,861 tests passing.
- 2: the gateway started with `--api https://x` and the query `ES` asks `/api/zones` and answers `FL1 UNREACHABLE NOCACHE`; expected the `line` of ES from `/api/v1/state.json`.
- 3: the committed scoreboard prints "has no headline field"; expected `Scoreboard: gate pass, 11 of 13 events at watch, 10 at confirmed, false-alarm target: does not meet`.
- 4: two runs of `npm run validate` on a clean tree leave `git status --short validation packages/engine/src/generated` non-empty; expected empty.
- 5: after a validate run the README block still shows the typed figures; expected it rewritten from the JSON.
- 6: `list_zones` on 27 quiet zones answers about 6,100 characters; expected under 1,800. `get_zone` answers about 4,600; expected under 900.
- 7: `field-kit/tasks.md` reports 17/102 done; expected the 85 finished subtasks checked.
- 8: the deployed Worker answers "not live" for `/live/*`; expected it to fetch from the `live` branch.
- 9: Red Eléctrica shows "Last updated <date>"; `population_missing` prints raw; a wrapped family counter starts a line with a comma.
- Edge cases kept: a string headline still prints as before; `full: true` answers what it answers today; a bundle credit line with a real date is not cut; field-kit tasks 19 and 20 stay open.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- With a current `dist/`, tests give the same results. Package manifests, `package.json` and `tsconfig*.json` do not change (3.1).
- The gateway in replay mode answers `ES`, `ES SHORT`, `OPEN` and `CREDITS` as before. `--api` lines from a fresh valid file decode with `decodeLine` (3.2).
- The session brief prints the same for a string headline, a missing scoreboard and every other line (3.3).
- `npm run validate` gives the same figures, settings hash and gate. `npm run build:catalog` leaves `catalog/` byte for byte unchanged. `reference/` stays read-only (3.4).
- The README outside the scoreboard block is unchanged (3.5).
- `get_line`, `list_blackouts` and `get_scoreboard` answer as before. `list_zones` and `get_zone` with `full: true` answer the entries unchanged (3.6).
- Task lists and generated docs are unchanged outside the lines of 2.9 to 2.11. Field-kit tasks 19 and 20 stay open (3.7).
- Every Worker setting other than `LIVE_ORIGIN` is unchanged (3.8).
- Figures of other sources, bundle credit lines, numeric magnitudes, a family counter that does not wrap, and the rest of `apps/web` render as before (3.9).

**Scope:**
Every input that is not one of the nine scenario kinds is unaffected. Each fix changes only the files named below.

## Hypothesized Root Cause

The causes are known from the investigation recorded in `bugfix.md`; they are listed here so the exploratory tests can confirm them.

1. **Partial alias (defect 1)**: `vitest.config.ts` aliases only `@flatline/engine`; the other three workspaces resolve through `main: ./dist/index.js`.
2. **Unbuilt child process (defect 1, test 2)**: the spawned `node src/main.ts` loads two packages from `dist/`, and no step builds them.
3. **Invented wire shape (defect 2)**: `apps/radio/src/api-client.ts` header says "an assumption: the Worker does not exist yet" and asks `/api/zones`. The live reading publishes `api/v1/state.json` instead.
4. **Test built on an invented input (defect 3)**: `session-brief.mjs` accepts only a string `headline`; its test uses a string, so the real object was never exercised.
5. **Clock in versioned files (defects 4, 5)**: `main.ts` passes `new Date().toISOString()` as `now`; `buildHeadline` writes it as `retrievedAt` of every Fact; `generatedBy.generatedAt`, `runtimeSeconds` and the Markdown lines repeat it. No script owns the README block.
6. **Whole entries returned (defect 6)**: `list_zones` and `get_zone` in `apps/worker/src/mcp/tools.ts` return state-file entries (with `grid`, `series`, `kind` statistics and notes).
7. **Stale bookkeeping (defects 7, 8)**: checkboxes and one generator sentence were not updated when code landed; `LIVE_ORIGIN` was left as a placeholder.
8. **Presentation shortcuts (defect 9)**: `Figure.tsx` and `FactText.tsx` skip the `shownCredit` that `WitnessRow.tsx` has; `magnitudeWording` prints the code; the counter joins parts with the text ", ".

## Correctness Properties

Property 1: Bug Condition - Each defect scenario gives the specified behavior

_For any_ scenario X where isBugCondition(X) holds, the fixed system SHALL give the behavior of its clause: aliased packages resolve without `dist/` and the whole suite passes (2.1, 2.2); the `--api` gateway reads `/api/v1/state.json`, relays published lines and treats a 404, a wrong shape, a closed port or a reading older than `staleAfterSeconds` as unreachable (2.3); the session brief prints the object headline and keeps the "has no headline field" line when a field is missing or not finite (2.4); two validate runs on an unchanged tree give identical bytes (2.5); the README block is written from the JSON (2.6); `list_zones` and `get_zone` answer within 1,800 and 900 characters (2.7, 2.8); the done tasks are checked and the NODE.md sentence is replaced (2.9, 2.10, 2.11); `LIVE_ORIGIN` is the `live` branch URL (2.12); the credit line holds no placeholder, the magnitude reason is words, and no line starts with a comma (2.13, 2.14, 2.15).

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.13, 2.14, 2.15**

Property 2: Preservation - Everything outside the nine scenarios is unchanged

_For any_ scenario X where isBugCondition(X) does NOT hold, the fixed system SHALL produce the same result as the original: tests with a current `dist/`, replay-mode gateway answers, string headlines, figures and gate of the scoreboard, README text outside the block, `get_line`, `list_blackouts`, `get_scoreboard`, `full: true` answers, untouched task lines and docs, other Worker settings, and every other rendering of `apps/web`.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9**

## Fix Implementation

### Changes Required

**1. Test resolution** (clauses 2.1, 2.2)

- **File**: `vitest.config.ts`. Build the alias list from `packages/*/package.json`: for each workspace whose `main` starts with `./dist/`, add `{ find: new RegExp("^@flatline/" + name + "$"), replacement: <abs path of packages/<name>/src/index.ts> }`. The name comes from the directory, so the four entries are `engine`, `catalog-types`, `adapters`, `compact`. Exact match only; a comment says a missing or stale build must not make a test pass or fail. Reading manifests happens in the config only; no manifest and no `tsconfig*.json` changes.
- **File**: `apps/radio/src/cli.e2e.test.ts`. In the describe "gateway as a child process" add `beforeAll(..., 120_000)` that runs `process.execPath` with `node_modules/typescript/bin/tsc -b packages/catalog-types packages/compact` from the repository root and expects exit code 0 (the child process still loads `dist/`; an alias does not reach it).
- **Test**: the whole suite after `npx tsc -b --clean` runs 215 files and 1,861 tests, all passing. A small test in `scripts/` checks that every workspace with `main` under `./dist/` has an alias, so a fifth package cannot silently miss one.

**2. Radio gateway `--api`** (clause 2.3)

- **File**: `apps/radio/src/api-client.ts`. Rewrite. `ZONES_PATH` becomes `/api/v1/state.json`. The body is accepted only when `validateStateFile` of `@flatline/catalog-types` accepts it; a 404, a wrong shape, a transport error and a closed port are the unreachable state (as today).
- Keep one copy of the last valid file and its fetch time in memory; ask again only when it is older than 60 s (a setting in `apps/radio/src/settings.ts`, with its derivation commented like its neighbors).
- Age: from `reading.generatedAt` and `reading.staleAfterSeconds`. A file older than `staleAfterSeconds` is never written as a live line: the client reports unreachable with `lastAnswerAgeSeconds` equal to the age, which gives `UNREACHABLE AGE=<n>M` through the existing `chooseLines`.
- **Relaying published lines.** The answerer builds lines from `ZoneResult`; the state file already holds the finished `line` and `lineShort`, and must not be rebuilt. The seam is a new optional member of `Lookup` in `packages/compact/src/lookup.ts`: `publishedLines?(zone): { line: string | null; lineShort: string | null } | null`. When the member exists, `answerQuery` uses it for a zone query and for `SHORT` and falls back to `resultFor` otherwise. Replay mode does not define it, so its output is byte for byte unchanged (3.2). A zone absent from the file, or whose `line` is null, gets the same reply replay mode gives a zone without a reading (`noAnswerLine`). `resultFor` is not used by the API client.
- `OPEN`: zones whose `level` is not `none` (`no_reading` is not an open zone; see the open question below), in the order and form of replay mode through `openLine`.
- `CREDITS`: the `creditLine` of each entry of `sources`, through `sendableCredit`.
- Header comment of `api-client.ts` rewritten to describe this. `docs/RADIO.md` `--api` text changes in `apps/radio/src/radio-doc-prose.ts`, then `node apps/radio/src/build-radio-doc.ts > docs/RADIO.md`. The docs-sync test keeps both in step.
- **Tests**: unit tests with a fake `Transport` for a fresh valid file, 404, wrong shape, throw, a file older than 2,700 s, a zone not in the file, `line: null`, `SHORT`, `OPEN`, `CREDITS`, and two queries within 60 s causing one fetch. A property test checks that every line produced decodes with `decodeLine`.

**3. Session brief** (clause 2.4)

- **File**: `scripts/hooks/session-brief.mjs`, function `scoreboardLine`. After the string case, accept an object `headline` when `headline.eventsDetectedAtWatch.value`, `headline.eventsTotal.value` and `headline.eventsDetectedAtConfirmed.value` are finite numbers and `headline.gateStatus` and `headline.falseAlarmTarget.verdict` are non-empty strings. Print `Scoreboard: gate <gateStatus>, <watch> of <total> events at watch, <confirmed> at confirmed, false-alarm target: <verdict>`. Otherwise keep "has no headline field". One line, so the 15-line bound holds.
- **File**: `scripts/hooks/session-brief.test.mjs`. Add a case on a copy of the real committed shape (not an invented string) expecting `gate pass, 11 of 13 events at watch, 10 at confirmed, false-alarm target: does not meet`, cases for each missing or non-finite field, and keep the string-headline case.

**4. Reproducible validate** (clause 2.5)

- **Retrieval record.** Add `scripts/validate/retrieval-record.json`: per fixture source (`ripe-atlas`, `ioda`, `ripestat`, `sensor-community`, `wspr`, `energy-charts`, `ree`) the UTC time its payloads were retrieved, taken once from the repository history of those fixtures and then committed. It lives beside the script, not in `fixtures/`, which stays untouched. A header says it is read by `scripts/validate`. A test checks that every source named in the scoreboard inputs has an entry.
- **File**: `scripts/validate/scoreboard-headline.ts`. `buildHeadline(body, retrievedAtFor)` takes the retrieval time of the sources of each Fact: the latest of the entries named by its `sourceId` (a function from `sourceId[]` to an ISO string, from the record). The Fact doc comment changes from "the time of the run" to "the latest retrieval of its sources".
- **Files**: `scripts/validate/scoreboard.ts`, `run.ts`, `main.ts`. Remove `generatedAt` from `generatedBy`; keep `script`, `inputs`, `settingsHash` and add the engine version. `RunDeps.now` is removed from the versioned path. `detector.runtimeSeconds` leaves the JSON and Markdown (`detector-markdown.ts` drops the "Run time" sentence for "Errors: … Missing files: …"; `scoreboard-markdown.ts` drops "at <time>") and is printed on stdout by `run.ts`, which already prints it. Elapsed time is measured with the clock in `main.ts` and passed only to the console line.
- **Generated files**: `packages/engine/src/generated` files that carry the run time are regenerated through the same path; their header still names the script and inputs.
- **Tests**: run `validate` twice on an in-memory file system (the `RunDeps` fake) with two different clocks and assert identical bytes of both outputs; assert the figures, settings hash and gate equal those in the committed scoreboard apart from the removed time fields; `git status --short validation packages/engine/src/generated` is empty after two real runs (manual check at the end of the task). `scoreboard.test.ts` and `scoreboard.property.test.ts` change only where they pass `generatedAt`.

**5. README block** (clause 2.6)

- **New file**: `scripts/validate/readme-block.ts`. Pure: `renderReadmeBlock(scoreboard): string` (the table and wording of today, the sentence "Generated by `npm run validate` from `validation/scoreboard.json`, settings hash `<hash>`.", and "Missed: …. … reached watch only." built from the per-event data of the scoreboard) and `replaceBlock(readme, block): string` that replaces what lies between `<!-- scoreboard:start -->` and `<!-- scoreboard:end -->` and fails if either marker is missing or doubled.
- **File**: `scripts/validate/run.ts`: after writing the scoreboard, read `README.md`, call `replaceBlock`, and write it only when the text differs. A README with no markers is an error on stderr and exit code 2, as for other write failures.
- **Test**: golden test on the committed scoreboard: the block equals the current README block except for the first sentence; `replaceBlock` leaves every byte outside the markers unchanged (property test over arbitrary surrounding text); running twice is idempotent; missing marker fails.

**6. MCP size** (clauses 2.7, 2.8)

- **File**: `apps/worker/src/mcp/tools.ts`. `list_zones` and `get_zone` get `inputSchema` with an optional boolean `full`, and a description sentence saying so.
- `list_zones` without `full`: a first sentence "N zones: a none, b watch, c confirmed, d no reading. Reading of <generatedAt> (fresh|stale)." built from `stamp(c)` and `reading.zonesByLevel`, then one entry per zone: `zone`, `level`, and only when the level is not `none`: `kind` (the `label`), `since`, `line`. With `full: true` the code path is the current one, untouched.
- `get_zone` without `full`: `zone`, `name`, `level`, `bin`, `probability` as a number with two decimals, `kind` label, `darkShare` as a number with its interval, `since`, `supportingBlocks`, `missingWitnesses`, `line`. With `full: true` the current path. A stale or absent reading answers exactly as today (the early returns stay first).
- Helpers go in a new `apps/worker/src/mcp/short-forms.ts` to keep `tools.ts` small; the Worker budget (10 ms CPU) is unaffected: the state file is already parsed.
- **File**: `scripts/mcp-docs.ts` (the generator behind `npm run live:docs`) describes the two forms; `docs/API.md` is regenerated with `npm run live:docs`.
- **Tests** in `handler.test.ts`: 27 quiet zones answer under 1,800 characters; a confirmed zone shows `kind`, `since`, `line`; `get_zone` under 900 characters; `full: true` equals the old answer (compared with the entry of the file); stale and absent readings unchanged; unknown zone message unchanged. A property test over generated state files checks the length bounds and that `full: true` is the identity on the entries.

**7. Task lists and NODE.md** (clauses 2.9, 2.10, 2.11)

- **File**: `.kiro/specs/field-kit/tasks.md`. For each of the 85 open subtasks under tasks 1 to 18, check that its code file and its test exist (a listing, not a guess) and change `- [ ]` to `- [x]` only then. Tasks 19 and 20 stay open (`packages/adapters/src/sentinel/*` does not exist). Any subtask whose file is missing stays open and is reported.
- **File**: `.kiro/specs/detection-engine/tasks.md`: task 28 to done.
- **File**: `apps/node/src/node-doc-prose2.ts`: replace "the Worker and its sentinel intake are not built either" by "The Worker has no sentinel intake yet."; regenerate with `node apps/node/src/build-node-doc.ts > docs/NODE.md`. `docs-sync.test.ts` guards the pair.
- **Test**: `session-brief.mjs` reports field-kit as 102 minus the open tasks 19 and 20 and their subtasks; a test over `docs/NODE.md` asserts the new sentence and the absence of the old.

**8. `LIVE_ORIGIN`** (clause 2.12)

- **File**: `apps/worker/wrangler.toml`: `LIVE_ORIGIN = "https://raw.githubusercontent.com/MoviqLink/flatline/live"`, with the comment above it changed to say that the workflow `live-reading` writes that branch every 15 minutes. Nothing else changes.
- **Test**: the existing test that fixes the empty value changes to the new value, and one assertion checks that all other `[vars]` and top-level keys equal the previous ones.

**9. Control panel wording** (clauses 2.13, 2.14, 2.15)

- **New file**: `apps/web/src/copy/credit.ts` with `shownCredit` moved from `sources/WitnessRow.tsx`. `WitnessRow.tsx`, `figure/Figure.tsx` (function `creditLine`) and `ui/FactText.tsx` import it; `SourcesPage.test.tsx` imports it from the new path. The registry line passes through `shownCredit`; `bundle.creditLines` are not passed through it.
- **File**: `apps/web/src/panel/view-model.ts`, `magnitudeWording`: a lookup `population_missing` to "no population figure for this zone" and `zero_dark_share` to "no share of the zone is dark"; no reason gives "Magnitude not available". An unknown future code falls back to the plain "Magnitude not available" rather than printing the code. `view-model.test.ts` (lines 80 to 83) and `RightPanel.test.tsx` (line 136) change to the words, and the change is recorded against requirement 11.19 of `control-panel`.
- **File**: `apps/web/src/beacons/FamilyCounterBar.tsx`: remove `{i > 0 ? ", " : ""}`. In the CSS file that styles `.family-counter`: `.family-counter-part { display: inline-block; white-space: nowrap; }` and `.family-counter-part + .family-counter-part { margin-left: 12px; }`. Its test changes to the new text.

### Open question

`no_reading` zones in `OPEN` (defect 2): `bugfix.md` says "level is not `none`". A zone with `no_reading` has no usable line, so it would print as open without a figure. This design follows `bugfix.md` literally for `watch` and `confirmed`, and excludes `no_reading` because "a source that cannot be reached is not evidence of an outage" (`data-truth`). The task states this choice in a test name. If the spec owner wants the literal reading, the filter is one line.

## Testing Strategy

### Validation Approach

Two phases. First, a test per defect that fails on the unfixed code and shows the cause. Then the same test passes after the fix, and preservation tests pass before and after. Each task adds its tests first, runs them on the unfixed code, then fixes.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples before each fix and confirm the cause in "Hypothesized Root Cause".

**Test Cases**:
1. **No-dist run**: `npx tsc -b --clean` then `npx vitest --run`; expect 46 failing files naming the three packages (will fail on unfixed code).
2. **Child process with no dist**: the gateway e2e test with `dist/` removed (will fail on unfixed code).
3. **Gateway against a state file**: a fake transport serving only `/api/v1/state.json`; query `ES` gives `FL1 UNREACHABLE NOCACHE` (will fail on unfixed code).
4. **Brief on the real scoreboard**: run the brief on the committed file and expect the summary (will fail on unfixed code).
5. **Two validate runs**: in-memory, two clocks; expect equal bytes (will fail on unfixed code).
6. **README block**: expect the block equals `renderReadmeBlock` of the committed JSON (will fail on unfixed code).
7. **MCP lengths**: 27 quiet zones, expect length under 1,800 (will fail on unfixed code).
8. **Task list and doc**: expect no `- [ ]` under tasks 1 to 18 of field-kit with existing code; expect the new NODE.md sentence (will fail on unfixed code).
9. **Config value**: expect the `live` URL (will fail on unfixed code).
10. **Wordings**: credit of `["ree"]` has no `<`; `population_missing` prints words; counter has no ", " text node (will fail on unfixed code).

**Expected Counterexamples**:
- Unresolved package entry errors; `UNREACHABLE` replies for a valid state file; "has no headline field"; differing `retrievedAt` between runs; long MCP answers.
- If a test passes on the unfixed code, the cause was wrong and the design is revisited before any fix.

### Fix Checking

**Goal**: For every X with C(X), the fixed system gives the behavior of its clause.

**Pseudocode:**
```
FOR ALL X WHERE isBugCondition(X) DO
  result := F'(X)
  ASSERT expectedBehavior(result)   // clauses 2.1 to 2.15
END FOR
```

### Preservation Checking

**Goal**: For every X without C(X), the result is the same as before.

**Pseudocode:**
```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT F(X) = F'(X)
END FOR
```

**Testing Approach**: Property-based tests where the input space is large (state files, README text, scoreboard values), recorded examples where it is small.

**Test Plan**: Observe the unfixed behavior first, then pin it.

**Test Cases**:
1. **Suite with dist**: after `npm run build`, the same tests pass as before (3.1).
2. **Replay gateway**: the existing gateway and e2e tests pass unchanged (3.2).
3. **Brief**: string headline, missing file and invalid JSON lines unchanged (3.3).
4. **Scoreboard figures**: the figures, settings hash and gate of two runs equal the committed ones; `npm run build:catalog` leaves `catalog/` unchanged (3.4).
5. **README**: every byte outside the markers is unchanged (3.5).
6. **MCP**: `get_line`, `list_blackouts`, `get_scoreboard` and the `full: true` answers equal the old ones (3.6).
7. **Docs and tasks**: a diff of the edited files shows only the lines named in 2.9 to 2.11 (3.7).
8. **Worker config**: every key other than `LIVE_ORIGIN` equal (3.8).
9. **Web**: other sources' credit lines, bundle credit lines, numeric magnitudes and a non-wrapping counter render as before (3.9).

### Unit Tests

- Alias list built from manifests; `beforeAll` build step.
- API client: each failure mode, age cut, 60 s cache, each query kind.
- `scoreboardLine` per field; `renderReadmeBlock`, `replaceBlock`; retrieval record lookup.
- `list_zones` and `get_zone` short forms; `shownCredit`; `magnitudeWording`; the counter text.

### Property-Based Tests

- Every line of the `--api` gateway, for any valid state file, decodes with `decodeLine` and never exceeds the long-line bound.
- For any README text with one marker pair, `replaceBlock` keeps every byte outside the pair and is idempotent.
- For any two clocks, `validate` outputs are identical.
- For any state file, `full: true` answers the entries unchanged, and the short forms stay within their bounds for up to 60 zones where 27 is the stated case.
- `shownCredit` never returns a string containing `<` and leaves a string without `<` unchanged.

### Integration Tests

- `npx tsc -b --clean` then `npm test`: 215 files and 1,861 tests pass.
- The gateway as a child process against a local HTTP server that serves a state file: replies relay the published lines.
- `npm run validate` twice, then `git status --short validation packages/engine/src/generated` is empty and the README block matches the JSON.
- `npm run live:docs`, then `docs/API.md` describes both MCP forms; `docs/RADIO.md` and `docs/NODE.md` equal their generators' output.
