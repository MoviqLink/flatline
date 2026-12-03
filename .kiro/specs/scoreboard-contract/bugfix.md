# Bugfix Requirements Document

## Introduction

The scoreboard page never shows the scoreboard. With the file that `npm run validate` writes today, `readScoreboardFile` returns `{ ok: false, path: "headline.falseAlarmsWatch" }`, and the page prints "Scoreboard not built" and "/validation/scoreboard.json: invalid field headline".

Two specs agreed on two shapes. The page (observatory-map) reads `headline` as a flat record of Facts, booleans, strings and numbers, plus `detection.rows`, `detection.ablation` and `controls`. The engine (detection-engine) writes the three false-alarm headline fields as groups `{ rate, upperLimit95, alarms, zoneHours, isUpperBound, boundedNotVerified }`, puts the detection rows in `detector.detector.events` (13 events, each with `zones`), the ablation rows in `detector.ablation` (9 rows), the control accounting in `detector.detector.accounting`, and writes no top-level `detection` and no top-level `controls`.

The file the engine writes is the contract: the acceptance gate, the film and the documents already read it. The fix is in the reader and the page. `scripts/validate`, `packages/engine` and `validation/scoreboard.json` do not change.

Root cause: the reader's check and the page's view were written against the observatory-map shape and never run against the file the engine writes. Fixing the headline check alone is not enough, because the reader would then stop at `detection`.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the reader is given the committed `validation/scoreboard.json` THEN the system rejects it with path `headline.falseAlarmsWatch`, because a group of Facts and booleans is not a Fact, boolean, string or number.

1.2 WHEN the headline check is passed but the file has no top-level `detection` THEN the system rejects it with path `detection`, although the detection rows exist in `detector.detector.events`.

1.3 WHEN the file has no top-level `controls` THEN the system rejects it with path `controls`, although the control accounting exists in `detector.detector.accounting`.

1.4 WHEN the file is rejected THEN the page shows "Scoreboard not built" with the rejected path, and none of the headline figures, per-event rows, ablation table, control accounting or credit lines.

1.5 WHEN the page renders a file that the reader accepted THEN the system shows the detection and ablation rows as generic tables built from the columns of the rows, with no per-event row of zones, highest level, delay to each level and kind, and no separate listing of the events that were missed or only reached watch.

### Expected Behavior (Correct)

2.1 WHEN the reader is given the committed `validation/scoreboard.json` THEN the system SHALL accept it.

2.2 WHEN the reader accepts a file in the engine's shape THEN the system SHALL hand the page one view containing: the headline with each false-alarm group kept as a group (rate with its upper limit, alarms, zone-hours and the two flags together, each Fact with its own certainty), the detection rows from `detector.detector.events`, the ablation rows from `detector.ablation`, the control accounting from `detector.detector.accounting`, the false-alarm verdict statement and the credit lines.

2.3 WHEN the reader is given a file in the old shape (flat headline, `detection.rows`, `detection.ablation`, `controls`) THEN the system SHALL accept it and produce the same view, so that tests using that shape keep passing.

2.4 WHEN a headline group, or any other required field, is broken (missing, wrong type, a non-finite number, a Fact without a valid certainty) THEN the system SHALL reject the file with the path of the broken field, for example `headline.falseAlarmsWatch.rate`.

2.5 WHEN the page renders a valid view THEN the system SHALL show, in this order: the headline figures (events total, reached watch, reached confirmed, the three false-alarm rates each with its upper limit, alarms called a blackout by mistake, median delay to watch and to confirmed, control zone-hours); one row per event with its zones, highest level, delay to each level and the kind; the events missed or that only reached watch, as visible as the confirmed ones; the ablation table; the control accounting; the credit lines.

2.6 WHEN `falseAlarmVerdict.statement` is present THEN the system SHALL show it as written, and when the target is not met the page SHALL say so through that statement.

2.7 WHEN a value is absent in the file (null, missing, or a Fact the engine did not produce) THEN the system SHALL show it as absent and SHALL NOT show zero.

2.8 WHEN the page shows any number THEN the system SHALL take it from the file, with the certainty it carries, and SHALL NOT type any figure into the page.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN the input is not an object, or a required field has the wrong type THEN the system SHALL CONTINUE TO return `{ ok: false, path }` and never throw.

3.2 WHEN the reader loads a file THEN the system SHALL CONTINUE TO accept Facts only with a finite value, a unit, a list of source ids, both times and a certainty of official, measured, inferred or reference.

3.3 WHEN the scoreboard is loading, missing or invalid THEN the page SHALL CONTINUE TO show the loading text, the "no scoreboard built" text, or the "Scoreboard not built" alert with the reason.

3.4 WHEN the page renders THEN the system SHALL CONTINUE TO show the method section and the credit lines, and every Fact SHALL CONTINUE TO carry its source and certainty label.

3.5 WHEN any other page, the catalogue, the engine, the validation script or `validation/scoreboard.json` is used THEN the system SHALL CONTINUE TO behave exactly as before.

### Bug Condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type ScoreboardFileJson
  OUTPUT: boolean

  RETURN X was written by the engine
         AND ( any of X.headline.falseAlarms* is a group
               OR X.detection is absent
               OR X.controls is absent )
END FUNCTION
```

```pascal
// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result <- readScoreboardFile'(X)
  ASSERT result.ok = true
     AND result.view.events = X.detector.detector.events
     AND result.view.ablation = X.detector.ablation
     AND result.view.accounting = X.detector.detector.accounting
     AND every Fact in result.view.headline has the certainty it has in X
END FOR
```

```pascal
// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT readScoreboardFile(X).ok = readScoreboardFile'(X).ok
END FOR
```
