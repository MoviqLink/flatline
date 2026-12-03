# Engine Recovery Realert Bugfix Design

## Overview

Two defects raise alerts no witness supports. A: at close, the family CUSUMs keep their value, the closing bin is published from pre-restart statistics, and a bin with no usable baseline counts as "below threshold"; held CUSUMs then re-enter and reopen a confirmed episode (12 of 14 simulation zones). B: a level witness accepts a same-day baseline of 4 bunched points, whose spread measures instrument noise (false watch in CZ 246 min before onset, LU, calibration saturation, factor 4.0).

Fix: (A) restart every detecting family's CUSUM at close and recompute the closing bin after the restart; level is none whenever no episode is open. (B) add the assumption `sameDayMinCoverage` = 0.5 and make `sameDayBaseline` return `baseline_too_short` for level windows that cover less than that share of their span. Then re-measure the calibration factor.

Paths below are under `packages/engine/src/` unless stated.

## Glossary

- **Bug_Condition (C)**: the condition in `bugfix.md` (close without restart, level above none with no open episode, level window with coverage below `sameDayMinCoverage` and status ok).
- **Property (P)**: closing bin is level none with every detecting CUSUM 0 and `lastZeroBin` = closing bin; watch or confirmed implies an open episode; short coverage implies `baseline_too_short`.
- **Preservation**: device and heartbeat baselines, long-enough level baselines, open-episode behaviour, Iberia detection, late replay, reference gate (1250 passes, 0 failures).
- **Detecting family**: a family whose CUSUM feeds the zone statistic.
- **Coverage**: (end - oldest point) / (end - start) of a same-day window, with end = min(t + to, t), start = t + from.
- **keepStateAt**: option of `runZoneWindow` that keeps the state at a bin for inspection.

## Bug Details

### Bug Condition

```
FUNCTION isBugCondition(X)
  INPUT: X of type (state, bin)
  OUTPUT: boolean
  RETURN (X.episodeClosesInBin AND NOT X.restartedCusums)
      OR (NOT X.episodeOpen AND X.level IN {watch, confirmed})
      OR (X.windowIsLevel AND X.coverage < sameDayMinCoverage AND X.status = "ok")
END FUNCTION
```

### Examples

- DE, 300 s bins: 21:30 P 0.01, episode closes, zone statistic 340, bin published confirmed. Expected: level none, CUSUMs 0. 21:35 to 21:50 no baseline, CUSUMs held (86.9, 80.0, 79.7, 93.6). 21:55 evidence -7.5, -4.5, -3.7: statistic 230.9, new confirmed episode, P 0.00. Expected: no new episode.
- LU grid, 4 points 705 to 707 MW within 20 min before t - 30 min: today ok (median 706, spread 1), 660 MW gives y = -31, evidence 73.5. Expected: too short. The same series over 2 h 15 is ok.
- Edge: closing bin evaluated for criterion 4 counts as below threshold, so a reopen needs new evidence crossing from zero.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Windows whose points all carry a silent count return the same outcome (count rule, hour-of-week baseline, slot ring).
- Level windows covering at least half their span with enough points return the same status, median, spread.
- Open episodes with unmet closing criteria: evidence, P, dark share, attribution test, windows, freeze, gate, criteria 2 and 7, all other settings unchanged.
- Reference events and Iberia: same onset and kind; grid baseline 54 rows, median 28173.5, spread 875.48 at 10:35.
- Late replay re-runs the same step from the copied state; hindsight gets the fix.

**Scope:** every input that does not close an episode, show a level without an open episode, or build a level same-day baseline with coverage below 0.5.

## Hypothesized Root Cause

1. **Close does not restart** (`levels/episode.ts:98-105,126`): the close branch leaves `zone/step.ts` CUSUM state untouched, and the level of the closing bin is computed from pre-restart statistics (`zone/step.ts:108,138,148-152`).
2. **CUSUM held without baseline** (`onset/cusum.ts:30`, `zone/device-family.ts:118-123`, `zone/level-family.ts:103-111`): a family without baseline returns the CUSUM unchanged, and a zone statistic of 0 counts for criterion 4.
3. **Level without episode** (`levels/levels.ts:45-53`): level derives from statistics alone, not from episode state.
4. **Count-only baseline gate** (`baseline/same-day.ts:30,71-78`): `sameDayMinBins` is the only test for level windows, so bunched points pass. The ring in `zone/memory.ts:45`, the evidence in `evidence/level-evidence.ts:112-114`, the resolver in `baseline/resolve.ts:29` and the view in `zone/view.ts:96` consume the status and must pass it through.

## Correctness Properties

Property 1: Bug Condition - Close restarts the zone

_For any_ zone run and bin where an episode closes, the fixed step SHALL set every detecting family's CUSUM to 0 with `lastZeroBin` = the closing bin, compute the zone statistic, block statistics, supporting families and level after that restart, so the closing bin has level none, and SHALL count that bin below the threshold for criterion 4.

**Validates: Requirements 2.1, 2.2, 2.3**

Property 2: Bug Condition - Level implies an open episode

_For any_ result of a zone run, level watch or confirmed SHALL imply that the result has an open episode. No episode opens in a bin where no detecting family's CUSUM rose, and after a zone's first episode closes no later bin has a level other than none unless a new episode opened from new evidence.

**Validates: Requirements 2.2, 2.4**

Property 3: Bug Condition - Short coverage is too short

_For any_ same-day window whose points carry no silent count and whose (end - oldest point) < `sameDayMinCoverage` x (end - start), `sameDayBaseline` SHALL return `{ status: "baseline_too_short", bins }` whatever the number of points.

**Validates: Requirements 2.5, 2.6**

Property 4: Bug Condition - Too-short family is excluded for the episode

_For any_ level family with a too-short baseline, the zone SHALL keep it out of the statistics, hold its CUSUM, add nothing to P(outage) or attribution, list it under `witnesses.baselineTooShort`, and keep it so for the whole episode if it was too short at the opening bin.

**Validates: Requirements 2.7**

Property 5: Preservation - Everything else is unchanged

_For any_ input where the bug condition does NOT hold, the fixed engine SHALL produce the same result as the original: device and heartbeat baselines, level windows with enough coverage, open episodes, Iberia and reference detection, late replay.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**

Calibration (2.8) is checked by the procedure below, not by a property.

## Fix Implementation

### Changes Required

**1. Close restart** (`levels/episode.ts:98-105,126`, `zone/step.ts:108,138,148-152`, `onset/cusum.ts:30`)
- At close, restart each detecting family's CUSUM to 0 with `lastZeroBin` = closing bin (new helper in `onset/cusum.ts`).
- Order in `step.ts`: decide close, restart, then recompute zone statistic, block statistics, supporting families and level. The closing bin is level none. It counts for criterion 4 (below threshold).
- `zone/device-family.ts:118-123` and `zone/level-family.ts:103-111`: families that hold the CUSUM for lack of baseline read the restarted value.

**2. Level none without an episode** (`levels/levels.ts:45-53`): level is none whenever no episode is open, at the point where the result is assembled (`zone/view.ts:96` reads it).

**3. Coverage setting** (settings file, after `sameDayMinBins`): `sameDayMinCoverage` = 0.5, kind assumption, meaning exactly: "A same-day baseline of a level witness counts only once its points cover at least half of its window, from its oldest point to the end of the window: a few consecutive points of a smooth series measure the noise of the instrument, not the ordinary change over hours."

**4. sameDayBaseline** (`baseline/same-day.ts:30,71-78`): for windows whose points carry no silent count: `end = min(t + to, t)`, `start = t + from`; if `(end - oldest) < sameDayMinCoverage * (end - start)` return `{ status: "baseline_too_short", bins }`. The rest is unchanged. The existing too-short handling downstream (`baseline/resolve.ts:29`, `zone/memory.ts:45`, `evidence/level-evidence.ts:112-114`, `zone/view.ts:96`) is tested, not re-implemented.

**5. Docs** (`docs/METHOD.md`): add the settings-table row and the "assumptions together" bullet, in order after `sameDayMinBins`. The calibration section sentence "The calibration factor rests on saturation" stays true. Add one decision line for this fix.

**6. Calibration** (in this order)
1. `npm run validate`.
2. Copy `calibration.factor` from `validation/scoreboard.json` digit for digit to `onsetCalibrationFactor.value`; rewrite its note from that run's figures.
3. `npm run validate` again; `calibration.matchesCommitted` must be true.
4. `npm run build:catalog` once.
Forecast: 4.0 becomes 3.7469120328392957. Check lines 559 and 561 of the generated statistics table (28173.5 and 0.063).

**7. Data-completion test figures**
- `ree/adapter.test.ts:105`: 61 -> 181.
- `attribution/iberia.test.ts` lines 89, 91, 92, 95, 99, 100, 114, 119, 135, 136: median 28173.5; spread 875.48 (2 dec); 54 rows; z -30.142 (2 dec); evidence 246.1 (0 dec); earlier rows 22:00 to 10:30; evidence 232.6; filter level -1.358 (2 dec); first evidence 232.6 (0 dec); four evidences 232.60, 232.68, 232.76, 232.76, so the bound `>300` becomes `>200`.
- `baseline/baseline.test.ts` lines 124, 130, 131, 134: median 28173.5, spread 875.48 (2 dec), deviation -30.14 (1 dec). Lines 160-165 unchanged.

### Files

- Writable: the files named above, their tests and testkit, `scripts/build-catalog/simulation.test.ts`, `docs/METHOD.md`, `validation/` and `catalog/` only through the npm scripts, and the settings file.
- Out of scope: `reference/`, every setting other than the one added and `onsetCalibrationFactor`, adapters, apps, the UI, any commit.
- Each new or edited file stays at 150 lines or fewer; split into pieces if needed.

## Testing Strategy

### Validation Approach

Surface the bug on unfixed code with tests, then check the fix and preservation. Per task run only the engine tests and `ree/adapter.test.ts`. Run full lint, typecheck and test once at the end.

### Exploratory Bug Condition Checking

**Goal**: confirm the root cause before the fix; if refuted, re-hypothesize.

**Test Cases**:
1. **Recovery example**: two device families in two blocks reach the cap, the episode recovers and closes, then four bins have no baseline, then baselines return with negative evidence (fails: reopens confirmed).
2. **Closing bin level**: same run, assert level none and CUSUMs 0 at the closing bin (fails: watch or confirmed).
3. **LU coverage**: grid with 4 points 705 to 707 MW in 20 min before t - 30 min expects too short (fails: ok); the same series over 2 h 15 expects ok (passes).
4. **Simulation regression** (`scripts/build-catalog/simulation.test.ts`, via `runZoneWindow` with `keepStateAt`): no episode opens in a bin where no detecting family's CUSUM rose; in zones whose first episode closes before scenario end, no later bin has level other than none (fails on 12 of 14 zones).

### Fix Checking

```
FOR ALL X WHERE isBugCondition(X) DO
  result := step'(X)
  ASSERT result.level IN {watch, confirmed} IMPLIES result.episode.open
  ASSERT closing bin has level none AND detecting CUSUMs = 0 AND lastZeroBin = closing bin
  ASSERT coverage < sameDayMinCoverage IMPLIES outcome = baseline_too_short
END FOR
```

### Preservation Checking

```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT step(X) = step'(X)
END FOR
```

Property-based testing fits because it covers many state and series shapes. Observe unfixed behaviour first, then pin it.

**Test Cases**:
1. **Count windows**: windows with silent counts give the same baseline outcome.
2. **Long level windows**: coverage of 0.5 or more gives the same status, median, spread.
3. **Open episode**: closing criteria unmet gives an identical result.
4. **Iberia and reference**: same onset and kind; `npm run validate` gate 1250 passes, 0 failures.

### Unit Tests

- `levels/episode.test.ts`: update the criterion 4 examples (closing bin counts) and the tests that list setting names (new `sameDayMinCoverage`).
- `sameDayBaseline`: coverage just below, at and above 0.5; count-bearing windows ignore coverage; the 4-point LU window.
- Close restart: CUSUM 0, `lastZeroBin` = closing bin, level none.

### Property-Based Tests

- Extend the generator in `zone-update.testkit.ts` to produce runs with closes, baseline gaps and level families with bunched points.
- P2 (level implies open episode) and P1 (restart at close) over generated runs, `*.property.test.ts` next to the code.
- P3 over random windows, and P5 as old-versus-new equality on count-bearing windows.

### Integration Tests

- The simulation regression above.
- `npm run validate` twice, then `npm run build:catalog` once, with the calibration procedure between.
- Late replay: a late observation inside the window gives the same restart and level.

### Forecast and Final Report

Forecast: calibration factor 4.0 -> 3.7469120328392957; Iberia and reference figures unchanged except the listed data-completion figures. Final report: at most 30 lines, listing the changed files, the new factor, the lines 559/561 check, and test results. Do not commit.
