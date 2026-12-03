# Bugfix Requirements Document

## Introduction

On a night with no outage the live reading put Germany on watch and Spain on confirmed. The proposed fix was to judge the level families (IODA and `grid`) against the hour-of-week baseline, feeding the engine the same hours of the three earlier weeks. That rule was built and measured on the recorded reading of 3 December 2026 (27 zones, 96 bins, no network). It made the night worse. Spec 13 alone left zero zones with a level. **The rule is not applied.** This spec writes that decision where the next reader will look for it, and fixes two defects found while measuring. Each defect makes the live reading write nothing for any zone.

Specs 15 (`live-reading-fixes`) and 13 (`engine-recovery-realert`) are already in the repository. With them the recorded night gives 27 zones with level `none`. This spec does not touch the engine. Every file and line below is that of commit `3f090d2`. Two specs landed since, so find each place by its name if a line has moved. Every value was checked on that commit, with the engine as it is there and with the changes of spec 13. The values are the same in both.

Glossary:

- Recorded night: the replies of the run of 3 December 2026, 03:41:50 UTC, window 19:40 to 03:40.
- Earlier weeks: the IODA jobs whose target holds `.minus1w`, `.minus2w` or `.minus3w`, made by `buildJobs` in `scripts/fixtures-fetch/run.ts`, and the same hours of Red Eléctrica and energy-charts.
- Dark-share family: a family that gives the engine a dark-share estimate. In the live reading that is only `ripe-atlas-probes`.
- Used family: a family listed in `ZoneResult.witnesses.used` for the bin.
- Credit line: `sources.<id>.creditLine` of the state file.
- Testkit run: `ran(options)` of `scripts/live/run-testkit.ts`, over the fake sources of `scripts/live/testkit.ts`.

### Decision recorded: the live reading keeps the same-day baseline

Measured on the recorded night (zones with a level / watch bins / confirmed bins):

- Today: 2 (DE, ES) / 103 / 46.
- With spec 13: 0 / 0 / 0, highest zone statistic 9.3 against a threshold of 46.78.
- With the earlier weeks for every level family: 6 (CL, CZ, IT, KE, PT, SI) / 417 / 42.
- With spec 13 and the earlier weeks: 7 (the same six and NL) / 381 / 97.

Cause: two or three weeks cannot measure how much a signal moves from one week to the next. The spread between weeks comes out near zero, a night 10 to 20 % away from the weekly median reads as several deviations, and an episode opens in the first bins and freezes that baseline for the whole night.

A second limit: `summariseSlot` (`packages/engine/src/baseline/ring.ts`) needs four values per hour. `gtr` and `gtr-norm` give two and hourly energy-charts gives one, so those signals can never have an hour-of-week baseline.

### Bug 1: a zone with witnesses and no dark share stops the whole reading

Reproduction: the testkit run `ran({ zones: ["DE", "ES", "PT"], down: ["atlas.ripe.net"], grid: ["DE"] })` throws `state file invalid at zones.DE.probability.sourceId`. On the recorded night with every `atlas.ripe.net` request refused, the run ends with `live snapshot failed, nothing written: state file invalid at zones.AL.probability.sourceId`.

Cause: `packages/engine/src/zone/view.ts:85` builds `fusedSourceIds` from the dark-share families only. `packages/engine/src/levels/assemble.ts:102`, `:108` and `:109` give those ids to `pOutage`, to the dark share and to its interval. `scripts/live/to-state.ts:101-107` copies the three as they come. With no dark-share family all three carry `sourceId: []`. `packages/catalog-types/src/validate-state.ts:31` rejects an empty `sourceId` and `scripts/live/build-files.ts:27` returns the error. No existing test has a zone with a used family and no dark-share family.

### Bug 2: the Red Eléctrica credit line is cut inside its date

Reproduction: the testkit run `ran({ zones: ["DE", "ES", "PT"], ree: "ok" })` has `sources.ree.creditLine` equal to `Source: Red Eléctrica de España. Last updated 2026-12-03T04:42:05.000+01:00` (75 characters). Its file `lite/DE.html` shows `Source: Red Eléctrica de España. Last updated 2026` and then `</li>`. `findRestricted` of `scripts/live/no-raw.ts:73`, given the `lite/` files of that run and the list `[2026]`, returns `"lite/DE.html"`. In a real run the lone `2026` equals an IODA value on some nights. The run then ends with `a raw value of a witness that may not be stored is in lite/AL.html` and nothing is written. On the recorded night this happens as soon as RIPE Atlas does not answer.

Cause: `scripts/live/lite-pages.ts:58` writes the credit lines with `items`, which cuts each item to `MAX_ITEM_TEXT`, 50 characters (`scripts/live/lite-html.ts:6` and `:48`). The cut falls after the year, and the date exclusion of `no-raw.ts` needs the whole `YYYY-MM-DD`. The cut also publishes an attribution without its date.

### Real reply shapes (values invented; same names, types and units)

- RIPE Atlas refused: every request to `atlas.ripe.net` fails with a network error. No reply is read.
- A zone with witnesses and no dark share, as it must be written: `{ name: "Germany", bin: 1796299500, level: "none", probability: { value: 0.00003, unit: "probability", sourceId: ["energy-charts"], observedAt: 1796299500, retrievedAt: 1796299500, certainty: "inferred" }, kind: null, darkShare: null, darkShareInterval: null, since: null, recovering: false, supportingBlocks: [], missingWitnesses: ["ripe-atlas"], … }`.
- Red Eléctrica, `meta["last-updated"]` of its JSON:API reply: `"2026-12-03T04:42:05.000+01:00"`. The credit line is `Source: Red Eléctrica de España. Last updated ` followed by that text.

### Bug condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type LiveReadingRun
  OUTPUT: boolean

  // Bug 1: a zone that is not no_reading has a used family and no dark-share family
  // Bug 2: a credit line is longer than 50 characters on a zone page
  RETURN (EXISTS z IN X.zones WHERE z.level != "no_reading"
            AND z.witnesses.used IS NOT EMPTY
            AND z.fusedDarkShare.sourceId IS EMPTY)
      OR (EXISTS c IN X.creditLines WHERE length(c) > 50)
END FUNCTION
```

```pascal
// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result <- liveReading'(X)
  ASSERT stateFileValidates(result)
     AND no_cut_credit_line(result.litePages, 120)
     AND (FOR ALL z IN result.zones WHERE z.darkShareSourceId IS EMPTY:
            z.darkShare = null AND z.darkShareInterval = null)
END FOR
```

```pascal
// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT liveReading(X) = liveReading'(X)
END FOR
```

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the live reading keeps the same-day baseline and the header comment of `scripts/live/sources-ioda.ts` (lines 1-2) does not say why the earlier weeks are not requested THEN the system leaves the decision unrecorded, and a later reader can build the earlier-weeks rule again, which on the recorded night gave 6 zones with a level where the same-day baseline gave 2.

1.2 WHEN a zone is not `no_reading`, has at least one used family and has no dark-share family (for example every `atlas.ripe.net` request is refused) THEN the system copies `sourceId: []` into `probability`, `darkShare` and `darkShareInterval`, `validate-state.ts:31` rejects the file, and the whole reading ends with `state file invalid at zones.<code>.probability.sourceId` and writes nothing for any zone.

1.3 WHEN a zone page carries a credit line longer than 50 characters (for example the Red Eléctrica line of 75 characters) THEN the system cuts it at `MAX_ITEM_TEXT` (50), publishing an attribution without its date, and the cut can leave a lone `2026` that `findRestricted` reports as a raw value, which stops the run with `a raw value of a witness that may not be stored is in lite/<code>.html` and writes nothing.

### Expected Behavior (Correct)

2.1 WHEN the live reading runs THEN the system SHALL keep the same-day baseline and SHALL NOT request the earlier weeks. The filter at `scripts/live/sources-ioda.ts:17` stays, and the test at `scripts/live/fetch-sources.test.ts:33` (no requested URL holds `minus`) stays unchanged and passing. The header comment of `scripts/live/sources-ioda.ts` gains five lines at most that say: the same hours of the three earlier weeks are not asked for; they were tried as the history of the hour-of-week baseline on the reading of 3 December 2026, a night with no outage; two or three weeks cannot measure the week-to-week spread and six zones got a level where the same-day baseline gave two; the live reading keeps the same-day baseline and says so in every result (`baselines`: kind `same_day`, weeks 0). No history entry is added to `packages/engine`, to `runZoneWindow` or to `BuildInput`, and no field is added to any file the reading writes.

2.2 WHEN a zone is not `no_reading` and `r.fusedDarkShare.sourceId` is not empty THEN the system SHALL write `probability`, `darkShare` and `darkShareInterval` exactly as today.

2.3 WHEN a zone is not `no_reading` and `r.fusedDarkShare.sourceId` is empty THEN the system SHALL write `darkShare` and `darkShareInterval` as `null` (there is no dark share to publish, and `0` would be an invented figure). It SHALL write `probability` with the value, unit, times and certainty of `r.pOutage` and with `sourceId` equal to the sorted, de-duplicated `sourceIds` of the zone descriptors (`ZoneInput.descriptors`) whose family is a used family. If that list is empty, `probability` SHALL be `null`.

2.4 WHEN the figures of a zone are written THEN the system SHALL keep the order of the keys of a zone as `probability`, `kind`, `darkShare`, `darkShareInterval`, so that `docs/API.md` stays equal to its generator and `scripts/live/docs-sync.test.ts` passes. `level`, `kind`, `since`, `missingWitnesses`, `line`, `lineShort` and the rest of the zone SHALL be computed as today, and the engine result SHALL NOT be modified. The figures of a zone SHALL live in a new file of their own, because `scripts/live/to-state.ts` has 145 lines and the limit is 150.

2.5 WHEN the testkit run `ran({ zones: ["DE", "ES", "PT"], down: ["atlas.ripe.net"], grid: ["DE"] })` is made THEN the system SHALL produce a state file that validates, with these exact values:

- `reading.zonesByLevel` is `{ none: 1, watch: 0, confirmed: 0 }` and `reading.zonesNoReading` is 2.
- `zones.DE.level` is `"none"`, `zones.DE.probability.sourceId` is `["energy-charts"]`, and `zones.DE.darkShare`, `zones.DE.darkShareInterval` and `zones.DE.kind` are `null`.
- `zones.DE.line` is `FL1.PRV DE 20261203T1205Z NONE P0.00 D0.00 I0.00-1.00 B0` (unchanged; the line format is not touched).
- `zones.DE.missingWitnesses` contains `"ripe-atlas"` and `sources["ripe-atlas"].answered` is `false`.
- `zones.ES.level` and `zones.PT.level` are `"no_reading"` with `probability` `null`.
- The file `lite/DE.html` contains `Dark share: none.`.

2.6 WHEN the testkit run `ran({ zones: ["DE", "ES", "PT"], grid: ["DE"] })` is made (RIPE Atlas answering) THEN the system SHALL give `reading.zonesByLevel` as `{ none: 3, watch: 0, confirmed: 0 }`, and `probability.sourceId`, `darkShare.sourceId` and `darkShareInterval.upper.sourceId` of DE SHALL all equal `["ripe-atlas"]`, before and after the fix.

2.7 WHEN the credit lines of a zone page are written THEN the system SHALL cut each at `MAX_TEXT`, 120 characters (`scripts/live/lite-html.ts:4`), not at 50. The other two lists (supporting blocks at `lite-pages.ts:54`, missing witnesses at `:55`) SHALL keep the limit of 50. Escaping, the removal of `http://` and `https://`, `MAX_ITEMS` and the page limit of 15,000 bytes SHALL NOT change, and `scripts/live/no-raw.ts` SHALL NOT change.

2.8 WHEN the testkit run `ran({ zones: ["DE", "ES", "PT"], ree: "ok" })` is made THEN the system SHALL write `lite/DE.html` containing the whole credit line of 75 characters, `findRestricted` given a `Map` of the `lite/` files of that run and the list `[2026]` SHALL return `null`, and `reading.zonesByLevel` SHALL be `{ none: 3, watch: 0, confirmed: 0 }` before and after.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a zone has a dark-share family THEN the system SHALL CONTINUE TO write `probability`, `darkShare` and `darkShareInterval` with the sources, values and certainty it writes today.

3.2 WHEN a zone is `no_reading` THEN the system SHALL CONTINUE TO write it as it does today, with `probability` `null`.

3.3 WHEN the supporting blocks or the missing witnesses of a zone page are written THEN the system SHALL CONTINUE TO cut each item at 50 characters, and SHALL CONTINUE TO escape text, remove `http://` and `https://`, apply `MAX_ITEMS` and keep the page under 15,000 bytes.

3.4 WHEN the live reading requests its sources THEN the system SHALL CONTINUE TO request no IODA job whose target holds `.minus1w`, `.minus2w` or `.minus3w`, and no endpoint, request, pause, setting or field changes.

3.5 WHEN the line of a zone is built THEN the system SHALL CONTINUE TO use the same line format, and `docs/API.md` SHALL CONTINUE TO equal its generator without regeneration.

3.6 WHEN the tests `scripts/live/fetch-sources.test.ts`, `scripts/live/main.test.ts`, `scripts/live/docs-sync.test.ts`, `scripts/live/lite-pages.property.test.ts`, `scripts/live/to-state.property.test.ts` and every `no-raw` test run THEN the system SHALL CONTINUE TO pass them unchanged. Two failures are known and are not part of this spec: the two tests of `scripts/mcp-docs.test.ts` (the MCP section of `docs/KIRO.md`) failed before this spec, so they are reported and not fixed here. The first property of `scripts/live/lite-pages.property.test.ts` failed once in 33 runs on its `url(` expectation, with random text, so on failure that file is run once more, and if it passes the failure is reported and the file is not edited.

3.7 WHEN the repository is checked THEN the system SHALL CONTINUE TO leave untouched `packages/engine`, `packages/adapters`, `packages/catalog-types`, `packages/compact`, `scripts/validate`, `scripts/build-catalog`, `scripts/fixtures-fetch`, `scripts/live/no-raw.ts`, `scripts/live/testkit.ts`, `scripts/live/zones.json`, `reference/`, `validation/`, `catalog/`, the settings file, the scoreboard, `apps/`, the workflow, the MCP tools, the docs and `.kiro/steering`, and every file SHALL stay at 150 lines or fewer. Nothing is committed.

3.8 WHEN tests are added THEN the system SHALL CONTINUE TO need no network and no IODA or RIPEstat value in any test or doc. The Bug 1 test is one new example test file with the two testkit runs of 2.5 and 2.6 and fails before the fix with the error of its reproduction. The Bug 2 test is one new case in `scripts/live/lite-pages.test.ts` with the testkit run of 2.8 and fails before the fix. Each new test passes after its fix.

### Execution scope

The work is exactly three tasks: (1) the header comment of `scripts/live/sources-ioda.ts`; (2) Bug 1 with its test file; (3) Bug 2 with its test case, then one final run of `npm run -s typecheck`, `npm run -s lint` and `npm test`. What already passes is not re-run or rewritten. No source, setting, field, docs page or refactor is added, and no task fetches anything.

The final report lists the files changed with the line count of each (150 or fewer), and for each bug the test that fails before and passes after. It gives the counts from `npm test` and any failure that was there before, confirms that `docs/API.md` was not regenerated, that no request was added and that no IODA or RIPEstat value is in any test or doc, and names anything that could not be done and why.
