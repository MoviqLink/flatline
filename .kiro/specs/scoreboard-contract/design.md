# Bugfix Design

## Overview

The reader `readScoreboardFile` checks the file against the shape the observatory-map spec assumed, and the page renders that shape. The engine writes another shape. The fix makes the reader accept the engine's shape (and the old one), return one normalised view, and makes the page render that view in the order the requirements set. The engine, the validation script and `validation/scoreboard.json` stay as they are.

Allowed write paths: `packages/catalog-types/src/scoreboard*.ts`, `apps/web/src/scoreboard/`, `apps/web/src/pages/ScoreboardPage.tsx`, their tests, and this spec's folder. Every source file stays at 150 lines or fewer.

## Glossary

- **Bug_Condition (C)**: a file written by the engine: a headline with false-alarm groups, no top-level `detection`, no top-level `controls`.
- **Property (P)**: the reader accepts such a file and returns a view with each group intact, and the rows and accounting from where the engine writes them.
- **Preservation**: files in the old shape give the same accept/reject result and the same view contents; broken input is still rejected with a path and never throws.
- **View**: the value `readScoreboardFile` returns on success. The type keeps the exported name `ScoreboardFile`, because `ScoreboardContext` and the page import it.

## Bug Details

### Bug Condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type ScoreboardFileJson
  OUTPUT: boolean
  RETURN X.headline.falseAlarmsWatch is a group
         OR X.detection is absent
         OR X.controls is absent
END FUNCTION
```

Counterexample: the committed `validation/scoreboard.json` gives `{ ok: false, path: "headline.falseAlarmsWatch" }`.

## Hypothesized Root Cause

1. `isHeadlineValue` accepts a Fact, boolean, string or finite number. A group is none of these.
2. After that, the reader requires `detection.rows`, `detection.ablation` and `controls`, which the engine never writes.
3. The page then builds its tables from those fields with a generic column table, which cannot show a row per event with zones and delays.

## Expected Behavior

The reader accepts the engine's file and the old shape, returns one view, and the page shows it in the order the requirements set (requirements 2.1 to 2.8).

### Where the engine writes each part (checked in the committed file)

| View field | Source path in the file |
| --- | --- |
| `headline` | `headline` |
| `events` | `detector.detector.events` (13 entries, each with `event`, `onsetUtc`, `zones[]`) |
| `ablation` | `detector.ablation` (9 entries: `pieceRemoved`, `neutralVersion`, `figures`, `changedFigures`) |
| `accounting` | `detector.detector.accounting` |
| `verdict` | `falseAlarmVerdict` (`verdict`, `statement`, `alarms`, `zoneHours`, ...) |
| `creditLines` | `creditLines` |

A zone entry holds `zone`, `highestLevel` (`none`, `watch` or `confirmed`), `firstWatchUtc`, `firstConfirmedUtc`, `delaySecondsToWatch`, `delaySecondsToConfirmed`, `kindAtFirstConfirmed` and `error`. The headline key for the verdict is `falseAlarmTarget`; the page uses the top-level `falseAlarmVerdict` for the statement and does not show both.

## Correctness Properties

Property 1: Bug Condition - the engine's file is accepted and kept whole

_For any_ file X with the engine's shape and arbitrary finite figures, the fixed reader returns `ok: true`; each of the three false-alarm headline groups appears in the view as a group with `rate`, `upperLimit95`, `alarms`, `zoneHours`, `isUpperBound` and `boundedNotVerified`; each Fact keeps its certainty; `events`, `ablation` and `accounting` equal the values at the paths in the table above.

**Validates: Requirements 2.1, 2.2**

Property 2: Rejection names the broken field

_For any_ engine-shaped file where one group member, one Fact, `events`, `ablation`, `accounting` or `creditLines` is broken, the reader returns `ok: false` and `path` is the path of that field (for example `headline.falseAlarmsWatch.rate`, `detector.ablation`).

**Validates: Requirements 2.4, 3.1**

Property 3: Preservation - the old shape still works

_For any_ file in the old shape the fixed reader returns the same `ok` as before and a view whose `events`/`ablation`/`accounting` come from `detection.rows`, `detection.ablation` and `controls`. The existing tests in `scoreboard.test.ts` pass unchanged.

**Validates: Requirements 2.3, 3.1, 3.2**

Property 4: The page shows what the file holds

_For any_ valid view the page shows each number from the file with its certainty label, shows an absent value as absent and never as zero, and shows `verdict.statement` verbatim.

**Validates: Requirements 2.5, 2.6, 2.7, 2.8**

## Fix Implementation

### Reader (`packages/catalog-types/src/`)

Split `scoreboard.ts` so that no file passes 150 lines:

- `scoreboard.ts`: the types (`ScoreboardFile` view, `FalseAlarmGroup`) and `readScoreboardFile`. It picks the engine path when `detector` is an object, otherwise the old path, and returns the same view type from both.
- `scoreboard-checks.ts`: `isRecord`, `isFactLike`, `isFalseAlarmGroup`, and a checker that returns the path of the first broken field.
- `scoreboard-view.ts`: builds the view from the engine file or the old file.

View type:

```ts
interface FalseAlarmGroup {
  rate: Fact; upperLimit95: Fact; alarms: Fact; zoneHours: Fact;
  isUpperBound: boolean; boundedNotVerified: boolean;
}
interface ScoreboardFile {
  headline: Record<string, ScoreboardHeadlineValue | FalseAlarmGroup>;
  events: readonly unknown[];      // one entry per event, each with zones
  ablation: readonly unknown[];
  accounting: Record<string, unknown>;
  verdict: Record<string, unknown> | null;
  creditLines: readonly string[];
}
```

Rules:

- A headline value is a Fact, boolean, string, finite number, a false-alarm group, or (for `calibration` and `falseAlarmTarget`) a plain record of finite numbers, strings and booleans. A group is checked member by member, in key order: `rate`, `upperLimit95`, `alarms`, `zoneHours`, `isUpperBound`, `boundedNotVerified`. A failure returns `headline.<field>.<member>`.
- Engine path: `detector.detector.events` must be an array, `detector.ablation` an array, `detector.detector.accounting` an object; the path of the first that fails is returned. Old path: as today.
- A missing optional piece (`falseAlarmVerdict`) gives `verdict: null`. The reader never invents a value and never turns a missing one into 0.
- The reader never throws and does not copy Facts: the same objects are passed on, so certainty is kept.
- The old `detection` and `controls` fields are not kept on the view. Every consumer is in the allowed paths (`HeadlineFigures.tsx`, `ScoreboardPage.tsx`, their tests); `ScoreboardContext.tsx` only imports the type.

### Page (`apps/web/src/scoreboard/`, `pages/ScoreboardPage.tsx`)

Order on the page, one section per file piece, each 150 lines or fewer:

1. `HeadlineFigures.tsx`: events total, reached watch, reached confirmed, three false-alarm rows (rate, upper limit, alarms of zone-hours, and a note when `isUpperBound` or `boundedNotVerified`), false blackout alarms, median delay to watch and to confirmed (shown as minutes with the seconds value kept in the label), control zone-hours; then the verdict statement from `verdict.statement`, as written.
2. `EventRows.tsx` (new): one row per event: name, onset, then per zone: zone code, highest level in words, delay to watch, delay to confirmed, kind. Levels are words, not colour only.
3. `MissedEvents.tsx` (new): events whose zones all have highest level `none` ("missed"), and events whose highest level is `watch` ("reached watch only"), in the same visual weight as the confirmed ones (same list style, same size). The confirmed count shown comes from counting the rows, and is checked against the headline Fact in the test.
4. `ScoreboardTable.tsx`: the ablation table: piece removed, the figures and `changedFigures`. A piece with no changed figure says so in words taken from the file's `changedFigures` being empty.
5. `ControlAccounting` (in `ScoreboardTable.tsx` or a new `ControlAccounting.tsx` if the file grows): the accounting groups by number of blocks, and the false-alarm counts.
6. Credits.

Absent values: a helper `absent()` returns the text "not in the file" (in `words.ts`). Null, undefined and missing all use it. A figure of 0 in the file shows as 0.

No figure is typed in the page. Words (labels, level names) are the only literals.

## Testing Strategy

### Reader tests (`packages/catalog-types`, Vitest and fast-check)

- `scoreboard.test.ts`: existing old-shape tests pass unchanged; a new test reads `validation/scoreboard.json` from disk (path resolved from the test file, no copy) and expects `ok: true`, 13 events, 9 ablation rows, and the three groups present.
- `scoreboard.property.test.ts`: fast-check builds an engine-shaped file with arbitrary finite figures and any of the four certainties; the reader accepts it, and every Fact in the view has the certainty it had. A second property breaks one field and checks the returned path.
- A broken-group example: `falseAlarmsWatch.rate` set to a string gives `headline.falseAlarmsWatch.rate`.

### Page tests (`apps/web`)

- `ScoreboardPage.test.tsx`: read the committed file from disk, pass it through the reader, render. Expect the confirmed count equals the count of events whose highest level is confirmed (10 in the committed file, derived by the test from the file, not typed), and that both missed events (`puertorico`, `bangladesh`) and the watch-only event (`cuba`) appear by name. Expect the verdict statement text verbatim. A file with a `null` delay renders the absent text, not 0.

### Final check

Build the site, open the scoreboard page in the built site, and report what it shows. Run `npm run lint`, `npm run typecheck`, `npm test` and the web tests once.
