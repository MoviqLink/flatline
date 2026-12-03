# Bugfix Requirements Document

## Introduction

The detection engine raises alerts that no witness supports in two ways. After an outage recovers, a "confirmed" episode reopens from CUSUM values that were held while no family had a usable baseline. In the simulation bundle, 12 of 14 zones (AT, BE, CH, CZ, DE, ES, FR, IT, LU, NL, PT, SI) open a new confirmed episode of kind undetermined, with P 0.00 and dark share 0.00, 20 to 25 minutes after the first episode closes. The closing bin is itself published as confirmed with P 0.01. Separately, a level witness is judged against a same-day baseline of as few as four consecutive points of a smooth series, which measures instrument noise. This produces false watch levels. The recorded Czechia event shows a first watch 246 minutes before onset, and calibration zone windows reach saturation, which pushes the onset calibration factor to 4.0.

Reproduction of defect A (DE, 300 s bins, onset threshold 46.78, family cap 93.56, block threshold 3.00): at 21:30 P falls to 0.01 and the episode closes, but the zone statistic is still 340, so the bin is published as confirmed. From 21:35 to 21:50 no family has a usable same-day baseline, so the zone statistic is 0 and the family CUSUMs are held (atlas 86.9, citizen-sensors 80.0, radio 79.7, grid 93.6). At 21:55 the baselines return with no device silent and evidence of -7.5, -4.5 and -3.7. The held CUSUMs re-enter, the zone statistic is 230.9, three blocks stand above 3.00, and a new confirmed episode opens with P 0.00 and lasts until 22:55.

Reproduction of defect B (simulation LU, before any fix): at 21:50 the grid witness has a baseline from 4 bins (19:05 to 19:20, median 706 MW, spread 1 MW). It reads 660 MW as y = -31, giving evidence 73.5. The zone goes confirmed electrical with P 1.00 and dark share 0.01, then stays watch with P 1.00 to the end.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN an episode closes THEN the system leaves the onset CUSUM of every detecting family at its value, so a CUSUM at the cap needs about an hour of negative evidence to drain.

1.2 WHEN an episode closes in a bin whose zone statistic is still above the threshold THEN the system publishes the closing bin with level watch or confirmed, because the level is computed from CUSUM statistics before any restart.

1.3 WHEN every family lacks a usable baseline after a close THEN the system reports a zone statistic of 0, counts that as "below the threshold since the close" for closing criterion 4, and holds each family's CUSUM unchanged.

1.4 WHEN families regain a baseline with no device silent and negative evidence THEN the system lets the held CUSUMs re-enter the zone statistic and opens a new confirmed episode with P 0.00 and dark share 0.00.

1.5 WHEN no episode is open and the CUSUM statistics are above a threshold THEN the system returns level watch or confirmed for that bin.

1.6 WHEN a level witness has at least `sameDayMinBins` (4) points in its same-day window, however closely they are bunched THEN the system builds a baseline from their median and 1.4826 x MAD, and a smooth series gives a spread near zero and an inflated evidence.

1.7 WHEN a level witness opens an episode on such a short baseline THEN the system freezes that baseline for the whole episode, and the watch level persists to the end of the run.

### Expected Behavior (Correct)

2.1 WHEN an episode closes THEN the system SHALL restart the CUSUM of every detecting family at 0, with `lastZeroBin` set to the closing bin.

2.2 WHEN an episode closes THEN the system SHALL compute the zone statistic, block statistics, supporting families and level of the closing bin after the restart, so the closing bin has level none.

2.3 WHEN the closing bin is evaluated against closing criterion 4 THEN the system SHALL count that bin as a bin below the threshold, so that a new episode needs new evidence crossing the threshold from zero.

2.4 WHEN a result has level watch or confirmed THEN the system SHALL have an open episode in that result.

2.5 WHEN the engine settings are read THEN the system SHALL provide the setting `sameDayMinCoverage` = 0.5 with kind assumption, placed after `sameDayMinBins` in the assumptions list, with the meaning: "A same-day baseline of a level witness counts only once its points cover at least half of its window, from its oldest point to the end of the window: a few consecutive points of a smooth series measure the noise of the instrument, not the ordinary change over hours."

2.6 WHEN `sameDayBaseline` is given a window whose points carry no silent count (a level witness) and (end - oldest point) < `sameDayMinCoverage` x (end - start), with end = min(t + to, t) and start = t + from THEN the system SHALL return `{ status: "baseline_too_short", bins }`, however many points the window holds.

2.7 WHEN a level family's baseline is too short THEN the system SHALL keep it out of the statistics, hold its CUSUM, add nothing to P(outage) or attribution, and list it under `witnesses.baselineTooShort`, and a family too short at the opening bin SHALL stay so for the whole episode.

2.8 WHEN the onset calibration factor is re-measured after the fix THEN the system SHALL store the value of `calibration.factor` from `validation/scoreboard.json` digit for digit in `onsetCalibrationFactor.value`, with its note rewritten from that run's figures, and `calibration.matchesCommitted` SHALL be true after a second `npm run validate`.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a window holds device or heartbeat points (every point carries a silent count) THEN the system SHALL CONTINUE TO return exactly the same baseline outcome as before, including the count rule, the hour-of-week baseline and the slot ring.

3.2 WHEN a level window covers at least half of its span and has enough points THEN the system SHALL CONTINUE TO return the same status, median and spread as before.

3.3 WHEN an episode is open and its closing criteria are not met THEN the system SHALL CONTINUE TO hold the episode open, with evidence, P(outage), dark share, attribution test, windows, freeze, gate, closing criteria 2 and 7 and every other setting unchanged.

3.4 WHEN a true outage is under way, as in the reference events and the Iberia case THEN the system SHALL CONTINUE TO detect it at the same onset, with the same kind, and the Iberia grid baseline of 54 rows, median 28173.5 and spread 875.48 at 10:35.

3.5 WHEN late observations arrive inside the late window THEN the system SHALL CONTINUE TO replay the same step from the copied state, so hindsight receives the same fix.

3.6 WHEN `npm run validate` runs THEN the system SHALL CONTINUE TO pass the reference gate with 1250 passes and 0 failures.

## Bug Condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type (state, bin) from a zone run
  OUTPUT: boolean

  RETURN (X.episodeClosesInBin AND X.restartedCusums = false)
      OR (X.episodeOpen = false AND X.level IN {watch, confirmed})
      OR (X.windowIsLevel AND X.coverage < sameDayMinCoverage AND X.status = "ok")
END FUNCTION
```

```pascal
// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result ← step'(X)
  ASSERT (result.level IN {watch, confirmed}) IMPLIES result.episode.open
  ASSERT closing bin has level none AND every detecting CUSUM = 0 AND lastZeroBin = closing bin
  ASSERT coverage < sameDayMinCoverage IMPLIES outcome = baseline_too_short
END FOR

// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT step(X) = step'(X)
END FOR
```
