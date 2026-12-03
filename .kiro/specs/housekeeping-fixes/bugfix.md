# Bugfix Requirements Document

## Introduction

Nine independent defects were found in the repository. Each is fixed by one task with its own test. They are listed in the order of the tasks.

1. `npm test` fails on a fresh install because library packages resolve to a missing `dist/`.
2. The radio gateway in `--api` mode asks for a path that nothing serves, so it never answers.
3. The session-brief hook never prints the scoreboard summary.
4. `npm run validate` is not reproducible: clock values enter versioned files.
5. The scoreboard block of the README is copied by hand.
6. The agent endpoint (MCP) answers with too much text.
7. Task lists and one generated document do not say what is done.
8. `LIVE_ORIGIN` is empty in the Worker configuration.
9. Three wordings of the control panel are wrong.

Requirement 2.14 replaces the clause "exactly as given" of requirement 11.19 of the existing spec `control-panel` (`.kiro/specs/control-panel`). The magnitude reason is now printed as words, and the existing test that fixes the code text changes with it.

Out of scope (known, left unfixed on purpose):

- `--at 2025-02-30T10:00:00Z` is accepted and read as 2 March (`apps/radio/src/cli.ts`).
- Outage Lab oddities: `target` with an unknown statistic answers `isError` false with a 5.5 KB list while `compare` answers `isError` true; `target` does not accept the `ES.peakShare` form; `target {event:"iberia"}` answers 48 KB.
- Every replay line carries `.PRV`, which is faithful to real time.
- Everything in `apps/web` other than the files named in defect 9, `apps/worker` other than `apps/worker/src/mcp` and `apps/worker/wrangler.toml`, `scripts/live` other than `npm run live:docs`, `packages/engine`, the weight of `catalog/`, `reference/`, `fixtures/`, `.kiro/steering/`, `docs/SOURCES.md` and `LICENSE`.

Bug conditions (C), with F the code before the fix and F' the code after:

```pascal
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

```pascal
// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result ← F'(X)
  ASSERT expected_behavior(result)   // clauses 2.1 to 2.15
END FOR

// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT F(X) = F'(X)
END FOR
```

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN `npm test` runs on a fresh install or after `npx tsc -b --clean` THEN the system fails 46 of 214 test files with "Failed to resolve entry for package" for `@flatline/catalog-types` (16 files), `@flatline/adapters` (14) and `@flatline/compact` (4), because `vitest.config.ts` aliases only `@flatline/engine` to its source and the other packages resolve to `./dist/index.js`. Only 1,561 of 1,856 tests run.

1.2 WHEN the test "gateway as a child process" in `apps/radio/src/cli.e2e.test.ts` runs with no `dist/` THEN the system fails, because the spawned `node src/main.ts` loads `@flatline/compact` and `@flatline/catalog-types` from `dist/` and nothing builds them first.

1.3 WHEN the radio gateway runs with `--api <url>` and receives `ES`, `ES SHORT` or `OPEN` THEN the system requests `/api/zones`, which nothing writes or serves, and every reply is `FL1 UNREACHABLE NOCACHE`. `docs/RADIO.md` documents `--api <url>` as working.

1.4 WHEN `node scripts/hooks/session-brief.mjs` runs with the committed `validation/scoreboard.json` THEN the system prints `Scoreboard: validation/scoreboard.json has no headline field`, because only a string headline is accepted and the file holds an object. The existing test uses an invented string headline.

1.5 WHEN `npm run validate` runs twice on an unchanged tree THEN the system changes `validation/scoreboard.json` (25 `retrievedAt` values, `generatedBy.generatedAt`, `detector.runtimeSeconds`) and two lines of `validation/SCOREBOARD.md` (generation time, run time), because the clock is written as the `retrievedAt` of every headline Fact.

1.6 WHEN the scoreboard changes THEN the system leaves the block between `<!-- scoreboard:start -->` and `<!-- scoreboard:end -->` in `README.md` as typed by hand, because no script writes or checks it.

1.7 WHEN `list_zones` is called on 27 zones THEN the system answers about 6,100 characters, because it returns the state-file entries whole.

1.8 WHEN `get_zone` is called THEN the system answers about 4,600 characters, because it returns the state-file entry whole.

1.9 WHEN `.kiro/specs/field-kit/tasks.md` is read THEN the system shows 85 subtasks under tasks 1 to 18 as `- [ ]` although their parent tasks are `- [x]`, their code exists and their tests pass, and the session-brief reports "field-kit: 17/102 tasks done".

1.10 WHEN `.kiro/specs/detection-engine/tasks.md` is read THEN the system shows task 28 (`docs/METHOD.md`) as open although the file exists and `scripts/validate/method-doc.test.ts` checks it.

1.11 WHEN `docs/NODE.md` is read THEN the system says "the Worker and its sentinel intake are not built either", although the Worker exists and only the sentinel intake is missing.

1.12 WHEN the Worker is deployed with `apps/worker/wrangler.toml` THEN the system serves "not live" forever, because `LIVE_ORIGIN` is `""`.

1.13 WHEN a figure or a fact text prints the registry credit line of Red Eléctrica THEN the system shows "Source: Red Eléctrica de España. Last updated <date>" with a literal placeholder, because `creditLine` in `figure/Figure.tsx` and `ui/FactText.tsx` print the registry line as is. Only `shownCredit` in `sources/WitnessRow.tsx` cuts it.

1.14 WHEN the engine gives a magnitude reason code THEN `magnitudeWording` in `panel/view-model.ts` prints the code, for example "Magnitude not available: population_missing".

1.15 WHEN the two parts of a family in `beacons/FamilyCounterBar.tsx` wrap onto two lines THEN the system starts the second line with a comma, because the parts are joined by the text ", ".

### Expected Behavior (Correct)

2.1 WHEN `npm test` runs with no `dist/` anywhere THEN the system SHALL resolve every workspace under `packages/` whose `main` starts with `./dist/` (today engine, catalog-types, adapters, compact) to `packages/<name>/src/index.ts` through an exact-match alias `@flatline/<name>` in `vitest.config.ts` (nothing under it), with a comment saying that a missing or stale build must not make a test pass or fail, and SHALL run all 215 files and 1,861 tests and pass them. `package.json`, the packages' manifests and `tsconfig*.json` SHALL NOT change.

2.2 WHEN the test "gateway as a child process" runs THEN the system SHALL first run, in a `beforeAll` of 120 s timeout in its describe, the repository's own `node_modules/typescript/bin/tsc -b packages/catalog-types packages/compact` from the root and expect exit code 0, so the spawned gateway finds its `dist/`.

2.3 WHEN the gateway runs with `--api <url>` THEN the system SHALL read `<url>/api/v1/state.json` and nothing else, and SHALL treat a 404, a body of the wrong shape (checked with `validateStateFile` of `@flatline/catalog-types`) or a closed port as unreachable (the `UNREACHABLE` lines). It SHALL:
- relay the `line` of the zone for a zone query and its `lineShort` for `SHORT`, without rebuilding a line the reading already published;
- give a zone the file does not hold, or whose `line` is null, the same reply the replay mode gives for a zone without a reading;
- answer `OPEN` with the zones whose level is not `none`, in the order and form of the replay mode;
- answer `CREDITS` from the credit lines of `sources` in the state file;
- take the age of the reading from the `reading` part of the file and its `staleAfterSeconds`, and never write a reading older than that (2,700 s) as a fresh live line but give `UNREACHABLE AGE=<n>M`;
- keep one copy of the last valid file in memory and ask again only when it is older than 60 s.

The header comment of `apps/radio/src/api-client.ts` and the `--api` text of `docs/RADIO.md` SHALL describe this, the latter through its generator `apps/radio/src/radio-doc-prose.ts` and regeneration with `node apps/radio/src/build-radio-doc.ts > docs/RADIO.md`.

2.4 WHEN `session-brief.mjs` reads a scoreboard whose headline is an object holding finite numbers for `eventsDetectedAtWatch.value`, `eventsTotal.value` and `eventsDetectedAtConfirmed.value`, and holding `gateStatus` and `falseAlarmTarget.verdict` THEN the system SHALL print `Scoreboard: gate <headline.gateStatus>, <headline.eventsDetectedAtWatch.value> of <headline.eventsTotal.value> events at watch, <headline.eventsDetectedAtConfirmed.value> at confirmed, false-alarm target: <headline.falseAlarmTarget.verdict>`, every figure read from the file (with the committed file: `gate pass, 11 of 13 events at watch, 10 at confirmed, false-alarm target: does not meet`). WHEN one of those fields is missing or not a finite number THEN the system SHALL keep the "has no headline field" line. A string headline SHALL print as before. The output SHALL stay at 15 lines or fewer.

2.5 WHEN `npm run validate` runs twice on an unchanged tree THEN the system SHALL produce identical bytes, so that `git status --short validation packages/engine/src/generated` stays empty. The `retrievedAt` of a Fact SHALL come from the retrieval record of the fixtures it was computed from (the latest when there are several) and never from the clock. Run time and run duration SHALL leave the versioned files and be printed on the console. `generatedBy` SHALL keep what identifies the run without a time (settings hash, engine version). No figure, no settings hash and no gate SHALL change.

2.6 WHEN `npm run validate` runs THEN the system SHALL rewrite the block between `<!-- scoreboard:start -->` and `<!-- scoreboard:end -->` in `README.md` from `validation/scoreboard.json`, with the same table and wording as today, without a generation time, saying "Generated by `npm run validate` from `validation/scoreboard.json`, settings hash `<hash>`." The sentence under the table ("Missed: …. … reached watch only.") SHALL also be written from the data. Nothing else in the README SHALL change.

2.7 WHEN `list_zones` is called without `full` THEN the system SHALL start with one sentence counting zones by level and giving the time of the reading and whether it is stale, then give one short entry per zone: `zone`, `level`, and only when the level is not `none`, `kind` (its label), `since` and `line`. With 27 quiet zones the whole answer SHALL be under 1,800 characters. WHEN `full: true` is given THEN the system SHALL answer exactly what it answers today (the entries of the file, unchanged).

2.8 WHEN `get_zone` is called without `full` THEN the system SHALL answer `zone`, `name`, `level`, `bin`, the probability as a number with two decimals, the kind label, the dark share as a number with its interval, `since`, `supportingBlocks`, `missingWitnesses` and `line`, in under 900 characters. WHEN `full: true` is given THEN the system SHALL answer exactly what it answers today. Both tools take an optional boolean `full`, and the description and input schema of each say so in one sentence. A stale or absent reading SHALL be said exactly as today, and `npm run live:docs` SHALL regenerate `docs/API.md` to describe the two forms.

2.9 WHEN `.kiro/specs/field-kit/tasks.md` is read THEN the system SHALL show as `- [x]` every subtask whose code and test exist, checked one by one against its file, and SHALL leave tasks 19 and 20 open because `packages/adapters/src/sentinel/*` does not exist.

2.10 WHEN `.kiro/specs/detection-engine/tasks.md` is read THEN the system SHALL show task 28 as done.

2.11 WHEN `docs/NODE.md` is read THEN the system SHALL say "The Worker has no sentinel intake yet.", changed in its generator `apps/node/src/node-doc-prose2.ts` and regenerated with `node apps/node/src/build-node-doc.ts > docs/NODE.md`.

2.12 WHEN the Worker is deployed THEN the system SHALL have `LIVE_ORIGIN = "https://raw.githubusercontent.com/MoviqLink/flatline/live"` in `apps/worker/wrangler.toml`, with the comment above it saying that the workflow `live-reading` writes that branch every 15 minutes. A test that fixes the empty value SHALL change to the new value.

2.13 WHEN a figure or a fact text prints a registry credit line THEN the system SHALL pass it through `shownCredit`, moved to the new file `copy/credit.ts` and imported from there in `sources/WitnessRow.tsx`, `figure/Figure.tsx` and `ui/FactText.tsx`. For sourceId `["ree"]` the source text SHALL hold no `<` and end in "España."; for `["ioda"]` it SHALL be unchanged. Credit lines from a bundle (`bundle.creditLines`) carry a real date and SHALL NOT change.

2.14 WHEN the engine gives a magnitude reason THEN `magnitudeWording` SHALL print words: `population_missing` gives "Magnitude not available: no population figure for this zone", and `zero_dark_share` gives "Magnitude not available: no share of the zone is dark". WHEN there is no reason THEN the text SHALL stay "Magnitude not available". This replaces the clause "exactly as given" of requirement 11.19 of the spec `control-panel`, and the existing test that fixes the code text SHALL change. The engine SHALL NOT change.

2.15 WHEN the two parts of a family in `FamilyCounterBar.tsx` wrap THEN the system SHALL NOT start a line with a comma: the text separator is removed, each `.family-counter-part` is `display: inline-block` with `white-space: nowrap`, and a part that follows another has a left margin of 12px, in the CSS file that already styles `.family-counter`. The existing test of the bar SHALL change to the new text, and nothing else in the bar changes.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a test runs with a current `dist/` present THEN the system SHALL CONTINUE TO pass the same tests with the same results, and the build, the package manifests and the tsconfig files SHALL CONTINUE TO be unchanged.

3.2 WHEN the radio gateway runs in replay mode THEN the system SHALL CONTINUE TO answer `ES`, `ES SHORT`, `OPEN` and `CREDITS` as before, and `--api` queries with a fresh valid file SHALL CONTINUE TO produce lines that decode with `decodeLine`.

3.3 WHEN `session-brief.mjs` runs on a string headline, a missing scoreboard, or any other part of its output THEN the system SHALL CONTINUE TO print what it printed before.

3.4 WHEN `npm run validate` runs THEN the system SHALL CONTINUE TO produce the same figures, settings hash and gate, `npm run build:catalog` SHALL CONTINUE TO leave `catalog/` byte for byte unchanged, and `reference/` SHALL CONTINUE TO be read-only.

3.5 WHEN the README is read outside the scoreboard block THEN the system SHALL CONTINUE TO show the same text.

3.6 WHEN `get_line`, `list_blackouts` or `get_scoreboard` is called THEN the system SHALL CONTINUE TO answer exactly as before, and `list_zones` and `get_zone` with `full: true` SHALL CONTINUE TO answer the entries of the file unchanged.

3.7 WHEN task lists and generated docs are read outside the lines named in 2.9 to 2.11 THEN the system SHALL CONTINUE TO show the same text, and field-kit tasks 19 and 20 SHALL CONTINUE TO be open.

3.8 WHEN the Worker is configured THEN the system SHALL CONTINUE TO have every setting of `apps/worker` other than `LIVE_ORIGIN` unchanged.

3.9 WHEN a figure of any other source, a bundle credit line, a magnitude with a numeric value, or a family counter that does not wrap is shown THEN the system SHALL CONTINUE TO render as before, and everything else in `apps/web` SHALL CONTINUE TO be unchanged.
