# Live Reading Gaps Bugfix Design

## Overview

The live reading has two defects that each make it write nothing for any zone, and one decision that is not written where the next reader will look.

- **Bug 1.** A zone that has a used family but no dark-share family (for example every `atlas.ripe.net` request is refused) gets `sourceId: []` on `probability`, `darkShare` and `darkShareInterval`. `validate-state.ts` rejects an empty `sourceId`, so the whole run ends with `state file invalid at zones.<code>.probability.sourceId`.
- **Bug 2.** The credit lines on a zone page are cut at `MAX_ITEM_TEXT` (50). The Red Eléctrica line (75 characters) loses its date, and the cut can leave a lone `2026` that `findRestricted` reports as a raw value, which stops the run.
- **Decision.** The live reading keeps the same-day baseline and does not request the earlier weeks. The filter and its test already exist. Only the reason is missing from the header of `sources-ioda.ts`.

The fix is exactly three changes and nothing else:

1. A header comment of at most five lines in `scripts/live/sources-ioda.ts`.
2. A new file `scripts/live/to-state-figures.ts` that builds `probability`, `darkShare` and `darkShareInterval` of a zone. `to-state.ts` calls it and stays at 150 lines or fewer.
3. The credit lines of a zone page are cut at `MAX_TEXT` (120) instead of 50. This is one new optional parameter on `items` and one argument at the call site.

The engine is not modified. Its result keeps `fusedSourceIds: []` when there is no dark-share family; the projection into the state file handles that case.

## Glossary

- **Bug_Condition (C)**: A run in which a zone that is not `no_reading` has a used family and an empty `fusedDarkShare.sourceId`, or a credit line is longer than 50 characters on a zone page.
- **Property (P)**: The state file validates, no credit line on a page is cut below 120 characters, and a zone without a dark-share family publishes `darkShare` and `darkShareInterval` as `null`.
- **Preservation**: Everything written today for runs outside the bug condition stays byte-equal: zones with a dark-share family, `no_reading` zones, the two other lists on a page, the line format and `docs/API.md`.
- **Dark-share family**: A family that gives the engine a dark-share estimate. In the live reading, only `ripe-atlas-probes`.
- **Used family**: A family listed in `ZoneResult.witnesses.used` for the bin.
- **`zoneOf`**: Function in `scripts/live/to-state.ts` that projects one engine result into a `StateZone`.
- **`items`**: Function in `scripts/live/lite-html.ts` that renders a bounded `<ul>` of escaped, cut text.
- **`findRestricted`**: Function in `scripts/live/no-raw.ts` that finds a raw restricted value in the written files. It is not changed.
- **Testkit run**: `ran(options)` of `scripts/live/run-testkit.ts` over the fake sources of `scripts/live/testkit.ts`.

## Bug Details

### Bug Condition

Bug 1: `view.ts` builds `fusedSourceIds` from the dark-share families only (`fusedFamilies.flatMap(...)`). `assemble.ts` gives that list to `pOutage`, to the fused dark share and to its interval. `zoneOf` copies the three Facts as they come. With no dark-share family each carries `sourceId: []`, and `validate-state.ts` (`list(f["sourceId"]).length === 0`) rejects it.

Bug 2: `zonePage` passes the credit lines to `items(credits)`, which applies `esc(x, MAX_ITEM_TEXT)`. The 50-character cut falls after `2026` in `Source: Red Eléctrica de España. Last updated 2026-12-03T…`.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type LiveReadingRun
  OUTPUT: boolean

  RETURN (EXISTS z IN X.zones WHERE z.level != "no_reading"
            AND z.witnesses.used IS NOT EMPTY
            AND z.fusedDarkShare.sourceId IS EMPTY)
      OR (EXISTS c IN X.creditLines WHERE length(c) > 50)
END FUNCTION
```

### Examples

- `ran({ zones: ["DE", "ES", "PT"], down: ["atlas.ripe.net"], grid: ["DE"] })`: expected a valid state file with DE at level `none`, `probability.sourceId = ["energy-charts"]`, `darkShare = null`, `darkShareInterval = null`. Actual: throws `state file invalid at zones.DE.probability.sourceId`.
- Recorded night with every `atlas.ripe.net` request refused: expected a written reading. Actual: `live snapshot failed, nothing written: state file invalid at zones.AL.probability.sourceId`.
- `ran({ zones: ["DE", "ES", "PT"], ree: "ok" })`: expected `lite/DE.html` with the whole 75-character Red Eléctrica line. Actual: the page shows `Source: Red Eléctrica de España. Last updated 2026` and `findRestricted(lite files, [2026])` returns `"lite/DE.html"`.
- `ran({ zones: ["DE", "ES", "PT"], grid: ["DE"] })` (RIPE Atlas answering): not in the bug condition. `probability.sourceId`, `darkShare.sourceId` and `darkShareInterval.upper.sourceId` of DE equal `["ripe-atlas"]` before and after.
- Edge: a zone with used families and no dark-share family whose descriptors for the used families all have empty `sourceIds`. `probability` is `null` (a Fact with no source is not written).

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- A zone with a dark-share family writes `probability`, `darkShare` and `darkShareInterval` with the same sources, values and certainty as today.
- A `no_reading` zone is written as today, with `probability: null`.
- The supporting-blocks and missing-witnesses lists on a page keep the 50-character cut, escaping, removal of `http://` and `https://`, `MAX_ITEMS` and the 15,000-byte page limit.
- The IODA filter `!j.target.includes(".minus")` and the test that no requested URL holds `minus` stay as they are. No request, pause, setting or field changes.
- The order of the zone keys stays `probability`, `kind`, `darkShare`, `darkShareInterval`, so `docs/API.md` still equals its generator.
- The line format is unchanged. `level`, `kind`, `since`, `missingWitnesses`, `line`, `lineShort` are computed as today.

**Scope:**
All inputs outside the bug condition are unaffected. In particular:
- Any run in which every non-`no_reading` zone has a non-empty fused `sourceId` and every credit line is 50 characters or fewer.
- Any change in `packages/engine`, `packages/adapters`, `packages/catalog-types`, `scripts/live/no-raw.ts`, `scripts/live/testkit.ts`, the settings file, the docs and the workflow (none is edited).

## Hypothesized Root Cause

The causes are read from the code, so they are known and not guesses. Each is confirmed by the reproduction in the Testing Strategy.

1. **Bug 1, the source list is the dark-share list.** `view.ts` takes `fusedSourceIds` from the families that have a dark-share estimate. `pOutage` is computed from every used family, so its sources should be the used families' sources, but it is given the dark-share list. With `ripe-atlas-probes` absent the list is empty. No existing test has a zone with a used family and no dark-share family.
2. **Bug 1, no guard at the projection.** `zoneOf` copies the three Facts without checking that `sourceId` is non-empty, and the fused dark share it copies is `fused?.mean ?? 0` with `FULL_RANGE`, which is an invented 0 when there is no fusion.
3. **Bug 2, one limit for three lists.** `items` has one limit, `MAX_ITEM_TEXT`, used for blocks, missing witnesses and credit lines. A credit line has a date at its end and needs the page-wide `MAX_TEXT`.
4. **Bug 2, the cut interacts with the restricted-value check.** `findRestricted` excludes a number only when it sits inside a whole `YYYY-MM-DD`. A cut after the year defeats the exclusion. `no-raw.ts` is correct and is not changed.

## Correctness Properties

Property 1: Bug Condition - Zones without a dark-share family and long credit lines are written whole

_For any_ live reading run where the bug condition holds (isBugCondition returns true), the fixed live reading SHALL produce a state file that validates; for every zone that is not `no_reading` and whose `r.fusedDarkShare.sourceId` is empty it SHALL write `darkShare` and `darkShareInterval` as `null` and `probability` with the value, unit, times and certainty of `r.pOutage` and `sourceId` equal to the sorted, de-duplicated `sourceIds` of the used families' descriptors (or `probability: null` when that list is empty); and every credit line on a zone page SHALL be cut at 120 characters, not 50, so that the Red Eléctrica line of 75 characters appears whole and `findRestricted` over the `lite/` files with `[2026]` returns `null`.

**Validates: Requirements 2.3, 2.4, 2.5, 2.7, 2.8**

Property 2: Preservation - Runs outside the bug condition are unchanged

_For any_ live reading run where the bug condition does NOT hold (isBugCondition returns false), the fixed live reading SHALL produce the same files as the original, preserving the three Facts of every zone with a dark-share family, the `no_reading` zones, the 50-character cut of the other two page lists, the key order of a zone, the line format, the IODA request set and the 15,000-byte page limit.

**Validates: Requirements 2.1, 2.2, 2.6, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8**

## Fix Implementation

### Changes Required

Assuming the root cause analysis is correct (it is read from the code):

**File 1**: `scripts/live/sources-ioda.ts`

**Specific Changes**:
1. **Header comment.** Add at most five lines to the existing two-line header. They say: the same hours of the three earlier weeks are not requested; they were tried as the history of the hour-of-week baseline on the reading of 3 December 2026, a night with no outage; two or three weeks cannot measure the week-to-week spread, and six zones got a level where the same-day baseline gave two; the live reading keeps the same-day baseline and says so in every result (`baselines`: kind `same_day`, weeks 0). The code, the filter and the imports are not touched. No figure from IODA or RIPEstat is written in the comment.

**File 2 (new)**: `scripts/live/to-state-figures.ts`

**Function**: `figuresOf(r: ZoneResult, descriptors: readonly ZoneWitness[])`

**Specific Changes**:
1. **Return shape.** Returns `{ probability, darkShare, darkShareInterval }` with the types of `StateZone`. It is pure and takes no clock.
2. **Case with a dark-share family** (`r.fusedDarkShare.sourceId.length > 0`): returns `r.pOutage`, `r.fusedDarkShare` and `{ lower: r.fusedDarkShareInterval.lower, upper: r.fusedDarkShareInterval.upper }` exactly as `zoneOf` builds them today (2.2, 3.1).
3. **Case without** (`sourceId` empty): `darkShare` and `darkShareInterval` are `null`. `probability` is `{ ...r.pOutage, sourceId }` where `sourceId` is the sorted, de-duplicated `sourceIds` of the descriptors whose `family` is in `r.witnesses.used`. If that list is empty, `probability` is `null`.
4. **Types only.** It imports types from `@flatline/catalog-types` and `@flatline/engine` and nothing from `apps/`. It does not import `to-state.ts`, so there is no import cycle.

**File 3**: `scripts/live/to-state.ts`

**Function**: `zoneOf`

**Specific Changes**:
1. **Optional fourth parameter.** `zoneOf(bundle, zone, r, descriptors = [])`. The existing three-argument callers (`lines.property.test.ts`) keep compiling and behave as before for zones that have a dark-share family.
2. **Use the new file.** In the non-`no_reading` branch, replace the three inline properties with `...figuresOf(r, descriptors)`, placed so that the key order stays `probability`, `kind`, `darkShare`, `darkShareInterval` (the `kind` key sits between them, so `probability` and `kind` are written as `probability: f.probability, kind: kindOf(r), darkShare: f.darkShare, darkShareInterval: f.darkShareInterval`).
3. **Call site.** In `toState`, pass `z.descriptors` as the fourth argument.
4. **Size.** The file is 145 lines today. The change removes about five lines and adds one import and one argument, so it stays at 150 or fewer. The new file is well under 150.

**File 4**: `scripts/live/lite-html.ts` and `scripts/live/lite-pages.ts`

**Specific Changes**:
1. **`items` gets a limit.** `items(list, limit = MAX_ITEM_TEXT)` and `esc(x, limit)`. The default keeps the two other lists exactly as they are (3.3).
2. **Credit lines.** In `zonePage`, `items(credits, MAX_TEXT)`, with `MAX_TEXT` imported from `lite-html.ts`. Escaping, `http(s)://` removal and `MAX_ITEMS` do not change.
3. **Not touched.** `no-raw.ts` is correct: given the whole date it excludes `2026` and returns `null`.

**Not changed (by design)**: `packages/engine`, `view.ts`, `assemble.ts`, `validate-state.ts`, `no-raw.ts`, `testkit.ts`, `run-testkit.ts`, the line format, `docs/API.md`, the IODA filter.

### Alternatives considered

- **Fix in the engine** (give `pOutage` the used families' sources in `view.ts`/`assemble.ts`). Rejected: the engine is out of scope and `pOutage`'s `sourceId` would change for every zone, which breaks 3.1 and the replay catalogue.
- **Relax `validate-state.ts`** to accept an empty `sourceId`. Rejected: it would publish a figure with no source, against the data-truth rule that every figure carries one.
- **Publish `darkShare: 0` with an empty list replaced by the used sources.** Rejected: the 0 is invented (`fused?.mean ?? 0`); there is no dark share to publish.
- **Raise `MAX_ITEM_TEXT` to 120 for all lists.** Rejected: it changes the other two lists (3.3) and the page size.

## Testing Strategy

### Validation Approach

Two phases: show the failure on the unfixed code with the reproductions of the requirements, then show the fix and the preservation. No test needs the network, and no IODA or RIPEstat value appears in any test.

### Exploratory Bug Condition Checking

**Goal**: Confirm the root cause before the fix.

**Test Plan**: Run the two testkit reproductions on the unfixed code and read the errors.

**Test Cases**:
1. **No dark share**: `ran({ zones: ["DE", "ES", "PT"], down: ["atlas.ripe.net"], grid: ["DE"] })` throws `state file invalid at zones.DE.probability.sourceId` (will fail on unfixed code).
2. **Cut credit line**: `ran({ zones: ["DE", "ES", "PT"], ree: "ok" })`, then `lite/DE.html` ends the line with `Last updated 2026</li>` and `findRestricted(map, [2026])` returns `"lite/DE.html"` (will fail on unfixed code).
3. **Dark share present**: `ran({ zones: ["DE", "ES", "PT"], grid: ["DE"] })` passes on unfixed code and is the control for the preservation checks.

**Expected Counterexamples**:
- An empty `sourceId` on `probability` for a zone with only grid witnesses.
- A credit line of 50 characters ending inside the date.
- Possible causes if the first reproduction passes: the descriptors of DE include a dark-share family even with RIPE Atlas down. Then re-read `view.ts` before changing anything.

### Fix Checking

**Goal**: For every input where the bug condition holds, the fixed reading gives the expected behavior.

**Pseudocode:**
```
FOR ALL X WHERE isBugCondition(X) DO
  result := liveReading'(X)
  ASSERT stateFileValidates(result)
     AND no_cut_credit_line(result.litePages, 120)
     AND (FOR ALL z IN result.zones WHERE z.darkShareSourceId IS EMPTY:
            z.darkShare = null AND z.darkShareInterval = null)
END FOR
```

### Preservation Checking

**Goal**: For every input where the bug condition does not hold, the fixed reading equals the original.

**Pseudocode:**
```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT liveReading(X) = liveReading'(X)
END FOR
```

**Testing Approach**: Property-based testing fits preservation because it covers many zone and text shapes that example tests miss. The existing property tests already do this (`to-state.property.test.ts`, `lite-pages.property.test.ts`, `lines.property.test.ts`) and run unchanged.

**Test Cases**:
1. **Dark-share zone**: the run of 2.6 gives `zonesByLevel { none: 3, watch: 0, confirmed: 0 }` and all three `sourceId` equal to `["ripe-atlas"]`, before and after.
2. **`no_reading` zone**: ES and PT in the first reproduction are `no_reading` with `probability: null`.
3. **Other page lists**: supporting blocks and missing witnesses are still cut at 50 characters and the page stays under 15,000 bytes.
4. **Request set**: `fetch-sources.test.ts` (no URL holds `minus`) passes unchanged.
5. **Docs**: `docs-sync.test.ts` passes, so `docs/API.md` is not regenerated.

### Unit Tests

- `scripts/live/to-state-figures.test.ts` (new, example tests, one file): the two testkit runs of 2.5 and 2.6. For 2.5: the state file validates; `zonesByLevel` `{ none: 1, watch: 0, confirmed: 0 }`; `zonesNoReading` 2; DE `probability.sourceId` `["energy-charts"]`; `darkShare`, `darkShareInterval`, `kind` null; `line` equals `FL1.PRV DE 20261203T1205Z NONE P0.00 D0.00 I0.00-1.00 B0`; `missingWitnesses` contains `ripe-atlas`; `sources["ripe-atlas"].answered` false; ES and PT `no_reading` with `probability` null; `lite/DE.html` contains `Dark share: none.`. For 2.6: the three `sourceId` values. It fails before the fix with the error of its reproduction.
- One new case in `scripts/live/lite-pages.test.ts` with the run of 2.8: `lite/DE.html` holds the whole 75-character line; `findRestricted(new Map(lite files), [2026])` is `null`; `zonesByLevel` `{ none: 3, watch: 0, confirmed: 0 }`. It fails before the fix.
- A direct case of `figuresOf` for an empty used-descriptor source list gives `probability: null`.

### Property-Based Tests

- The existing `to-state.property.test.ts`, `lite-pages.property.test.ts` and `lines.property.test.ts` run unchanged. If the first property of `lite-pages.property.test.ts` fails on its `url(` expectation (a known flake with random text, 1 in 33 runs), the file is run once more and, if it passes, the failure is reported and the file is not edited.
- No new property test is added: the new behavior is a fixed projection with two cases, covered by examples.

### Integration Tests

- The two testkit runs above are the integration tests: they go from fake sources through the engine, `toState`, the lite pages and `findRestricted`.
- Final run, once: `npm run -s typecheck`, `npm run -s lint`, `npm test`. The two known failures of `scripts/mcp-docs.test.ts` are reported and not fixed here. All changed files are checked to be 150 lines or fewer. Nothing is committed and nothing is fetched.
