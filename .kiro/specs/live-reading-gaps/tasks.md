# Implementation Plan

No task fetches anything and nothing is committed. Every changed file stays at 150 lines or fewer. The engine, `no-raw.ts`, `testkit.ts`, `docs/API.md` and every other file listed in requirement 3.7 are not edited.

- [x] 1. Record the same-day baseline decision in `scripts/live/sources-ioda.ts`
  - [x] 1.1 Add the header comment
    - Add at most five lines to the existing two-line header of `scripts/live/sources-ioda.ts`.
    - The lines say: the same hours of the three earlier weeks are not requested; they were tried as the history of the hour-of-week baseline on the reading of 3 December 2026, a night with no outage; two or three weeks cannot measure the week-to-week spread and six zones got a level where the same-day baseline gave two; the live reading keeps the same-day baseline and says so in every result (`baselines`: kind `same_day`, weeks 0).
    - Do not touch the code, the filter at line 17 or the imports. Write no IODA or RIPEstat value in the comment.
    - _Bug_Condition: isBugCondition(input) from design, defect 1.1 (decision unrecorded)_
    - _Preservation: no request, filter, setting or field changes_
    - _Requirements: 1.1, 2.1, 3.4_

  - [x] 1.2 Run `scripts/live/fetch-sources.test.ts`
    - Run `npx vitest --run scripts/live/fetch-sources.test.ts`.
    - **EXPECTED OUTCOME**: passes unchanged, including the test that no requested URL holds `minus`.
    - _Requirements: 2.1, 3.4, 3.6_

- [x] 2. Fix Bug 1: a zone with used families and no dark-share family stops the whole reading
  - [x] 2.1 Write the new example test file and confirm it fails
    - Create `scripts/live/to-state-figures.test.ts` with the two testkit runs, using `ran(options)` of `scripts/live/run-testkit.ts`. No network, no IODA or RIPEstat value.
    - Run 2.5, `ran({ zones: ["DE", "ES", "PT"], down: ["atlas.ripe.net"], grid: ["DE"] })`: the state file validates; `reading.zonesByLevel` is `{ none: 1, watch: 0, confirmed: 0 }`; `reading.zonesNoReading` is 2; `zones.DE.level` is `"none"`; `zones.DE.probability.sourceId` is `["energy-charts"]`; `zones.DE.darkShare`, `darkShareInterval` and `kind` are `null`; `zones.DE.line` is `FL1.PRV DE 20261203T1205Z NONE P0.00 D0.00 I0.00-1.00 B0`; `missingWitnesses` contains `"ripe-atlas"`; `sources["ripe-atlas"].answered` is `false`; ES and PT are `"no_reading"` with `probability` `null`; `lite/DE.html` contains `Dark share: none.`.
    - Run 2.6, `ran({ zones: ["DE", "ES", "PT"], grid: ["DE"] })`: `zonesByLevel` is `{ none: 3, watch: 0, confirmed: 0 }`; `probability.sourceId`, `darkShare.sourceId` and `darkShareInterval.upper.sourceId` of DE all equal `["ripe-atlas"]`.
    - Add one direct case of `figuresOf` where the used descriptors have no `sourceIds`: `probability` is `null`.
    - Run `npx vitest --run scripts/live/to-state-figures.test.ts` on the UNFIXED code.
    - **EXPECTED OUTCOME**: the 2.5 case FAILS with `state file invalid at zones.DE.probability.sourceId` (the `figuresOf` case fails because the file does not exist yet). The 2.6 case passes and is the control. Do not fix the code or the test to make it pass. Record the failure.
    - _Bug_Condition: isBugCondition(input) where a zone is not no_reading, has a used family and r.fusedDarkShare.sourceId is empty_
    - _Expected_Behavior: expectedBehavior(result) from design, Property 1_
    - _Requirements: 1.2, 2.3, 2.5, 2.6, 3.8_

  - [x] 2.2 Add `scripts/live/to-state-figures.ts`
    - Export pure `figuresOf(r: ZoneResult, descriptors: readonly ZoneWitness[])` returning `{ probability, darkShare, darkShareInterval }` with the types of `StateZone`. Import types only from `@flatline/catalog-types` and `@flatline/engine`; do not import `to-state.ts`.
    - When `r.fusedDarkShare.sourceId.length > 0`: return `r.pOutage`, `r.fusedDarkShare` and `{ lower: r.fusedDarkShareInterval.lower, upper: r.fusedDarkShareInterval.upper }`, as `zoneOf` builds them today.
    - Otherwise: `darkShare` and `darkShareInterval` are `null`; `probability` is `{ ...r.pOutage, sourceId }` with `sourceId` the sorted, de-duplicated `sourceIds` of the descriptors whose `family` is in `r.witnesses.used`, or `null` when that list is empty.
    - _Bug_Condition: isBugCondition(input) from design_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: zones with a dark-share family are written as today_
    - _Requirements: 2.2, 2.3, 2.4, 3.1_

  - [x] 2.3 Wire `scripts/live/to-state.ts`
    - Change `zoneOf(bundle, zone, r, descriptors = [])` so the three-argument callers in `lines.property.test.ts` still compile.
    - In the non-`no_reading` branch use `figuresOf(r, descriptors)` and keep the key order `probability`, `kind`, `darkShare`, `darkShareInterval`.
    - In `toState`, pass `z.descriptors` as the fourth argument.
    - Leave `no_reading` zones, `level`, `kind`, `since`, `missingWitnesses`, `line` and `lineShort` as they are. Check the file stays at 150 lines or fewer.
    - _Preservation: no_reading zones keep probability null; the line format and docs/API.md do not change_
    - _Requirements: 2.4, 3.2, 3.5, 3.7_

  - [x] 2.4 Run the tests for Bug 1
    - Run `npx vitest --run scripts/live/to-state-figures.test.ts scripts/live/main.test.ts scripts/live/docs-sync.test.ts scripts/live/to-state.property.test.ts`.
    - **EXPECTED OUTCOME**: all pass. The new test now passes where it failed in 2.1. `docs/API.md` is not regenerated.
    - _Requirements: 2.5, 2.6, 3.1, 3.2, 3.5, 3.6_

- [x] 3. Fix Bug 2: the Red Eléctrica credit line is cut inside its date, then final checks and report
  - [x] 3.1 Add the new case to `scripts/live/lite-pages.test.ts` and confirm it fails
    - Add one case using `ran({ zones: ["DE", "ES", "PT"], ree: "ok" })`: `lite/DE.html` contains the whole 75-character line `Source: Red Eléctrica de España. Last updated 2026-12-03T04:42:05.000+01:00`; `findRestricted(new Map(<lite files of the run>), [2026])` from `scripts/live/no-raw.ts` returns `null`; `reading.zonesByLevel` is `{ none: 3, watch: 0, confirmed: 0 }`.
    - Run `npx vitest --run scripts/live/lite-pages.test.ts` on the code without the cut change.
    - **EXPECTED OUTCOME**: the new case FAILS (the page ends the line with `Last updated 2026</li>` and `findRestricted` returns `"lite/DE.html"`). Do not fix the code or the test to make it pass. Record the failure.
    - _Bug_Condition: isBugCondition(input) where a credit line is longer than 50 characters on a zone page_
    - _Expected_Behavior: expectedBehavior(result) from design, Property 1_
    - _Requirements: 1.3, 2.7, 2.8, 3.8_

  - [x] 3.2 Apply the 120-character cut
    - In `scripts/live/lite-html.ts` give `items` and `esc` a limit parameter: `items(list, limit = MAX_ITEM_TEXT)`. The default keeps the supporting-blocks and missing-witnesses lists at 50.
    - In `scripts/live/lite-pages.ts` change the credit-line call to `items(credits, MAX_TEXT)` and import `MAX_TEXT` from `lite-html.ts`.
    - Do not change escaping, the removal of `http://` and `https://`, `MAX_ITEMS`, the 15,000-byte limit or `scripts/live/no-raw.ts`.
    - _Bug_Condition: isBugCondition(input) from design_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: the other two lists keep the 50-character cut_
    - _Requirements: 2.7, 2.8, 3.3, 3.7_

  - [x] 3.3 Run the tests for Bug 2
    - Run `npx vitest --run scripts/live/lite-pages.test.ts scripts/live/lite-pages.property.test.ts` and every `no-raw` test (`npx vitest --run scripts/live/no-raw`).
    - **EXPECTED OUTCOME**: all pass; the new case passes where it failed in 3.1. If the first property of `lite-pages.property.test.ts` fails on its `url(` expectation, run that file once more; if it passes, report the failure and do not edit the file.
    - _Requirements: 2.7, 2.8, 3.3, 3.6_

  - [x] 3.4 Run the final checks once
    - Run `npm run -s typecheck`, `npm run -s lint` and `npm test`, each once.
    - The two tests of `scripts/mcp-docs.test.ts` failed before this spec; report them and do not fix them.
    - Check that every changed or new file has 150 lines or fewer.
    - _Requirements: 3.6, 3.7_

  - [x] 3.5 Produce the final report
    - List the files changed, each with its line count (150 or fewer).
    - For each bug, name the test that fails before the fix and passes after: Bug 1 `scripts/live/to-state-figures.test.ts`, Bug 2 the new case in `scripts/live/lite-pages.test.ts`.
    - Give the counts from `npm test` and any failure that was there before.
    - Confirm that `docs/API.md` was not regenerated, that no request was added, that no IODA or RIPEstat value is in any test or doc, and that nothing was committed.
    - Name anything that could not be done and why.
    - _Requirements: 3.4, 3.5, 3.7, 3.8_
