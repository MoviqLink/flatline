# Implementation Plan

## Overview

Six tasks fix the close-and-reopen defect and the short same-day baseline defect, then re-measure the onset calibration factor.

## Notes

- Paths are under `packages/engine/src/` unless stated.
- Per task, run only the engine tests and `packages/adapters/src/ree/adapter.test.ts`. Run full lint, typecheck and test once, in task 6.
- If `task_update` refuses, write the code task by task and mark `[x]` in this file when the tests pass.
- Do not commit. Do not touch `reference/`.
- Each new or edited file stays at 150 lines or fewer.

## Tasks

- [x] 1. Update data-completion test figures and add the `sameDayMinCoverage` setting
  - Update `packages/adapters/src/ree/adapter.test.ts:105`: 61 -> 181.
  - Update `attribution/iberia.test.ts` lines 89, 91, 92, 95, 99, 100, 114, 119, 135, 136: median 28173.5; spread 875.48 (2 dec); 54 rows; z -30.142 (2 dec); evidence 246.1 (0 dec); earlier rows 22:00 to 10:30; evidence 232.6; filter level -1.358 (2 dec); first evidence 232.6 (0 dec); four evidences 232.60, 232.68, 232.76, 232.76; bound `>300` becomes `>200`.
  - Update `baseline/baseline.test.ts` lines 124, 130, 131, 134: median 28173.5, spread 875.48 (2 dec), deviation -30.14 (1 dec). Lines 160-165 stay.
  - Add `sameDayMinCoverage` = 0.5, kind assumption, after `sameDayMinBins`, in `types/settings.ts`, `settings/settings.ts` and `detector-settings.json`, with the exact meaning text from design.md (Fix Implementation, item 3).
  - Update the tests that list setting names so they include `sameDayMinCoverage` in order.
  - Run the engine tests and `ree/adapter.test.ts`.
  - _Requirements: 2.5, 3.4_

- [x] 2. Same-day coverage rule
  - Write **Property 3: Bug Condition** - Short coverage is too short (`baseline/same-day.property.test.ts`)
    - For random level windows (no silent count) with (end - oldest) < `sameDayMinCoverage` x (end - start), `end = min(t + to, t)`, `start = t + from`, assert `{ status: "baseline_too_short", bins }` whatever the point count.
    - Run on UNFIXED code first: expect FAILURE (4 bunched points return ok).
  - Write **Property 4: Bug Condition** - Too-short family is excluded for the episode
    - A level family with a too-short baseline is out of the statistics, its CUSUM is held, it adds nothing to P(outage) or attribution, it is listed under `witnesses.baselineTooShort`, and it stays so for the whole episode if too short at the opening bin.
    - Also check the downstream pass-through (`baseline/resolve.ts:29`, `zone/memory.ts:45`, `evidence/level-evidence.ts:112-114`, `zone/view.ts:96`).
  - Write **Property 5: Preservation** - Count windows and long level windows unchanged
    - Observe on unfixed code. For windows with a silent count on every point, old and new outcomes are equal. For level windows with coverage of 0.5 or more and enough points, status, median and spread are equal.
    - Must PASS before and after the fix.
  - Add the LU example: 4 points 705 to 707 MW within 20 min before t - 30 min give too short; the same series over 2 h 15 gives ok. Add unit cases for coverage just below, at and above 0.5.
  - Implement the rule in `baseline/same-day.ts:30,71-78`: for windows with no silent count, return `baseline_too_short` when `(end - oldest) < sameDayMinCoverage x (end - start)`. The rest is unchanged. Split the file if it passes 150 lines.
  - Re-run the same tests: Property 3 and 4 now pass, Property 5 still passes. The Iberia grid baseline stays 54 rows, median 28173.5, spread 875.48 at 10:35.
  - Run the engine tests and `ree/adapter.test.ts`.
  - _Bug_Condition: isBugCondition(X) where X.windowIsLevel AND X.coverage < sameDayMinCoverage AND X.status = "ok"_
  - _Expected_Behavior: coverage < sameDayMinCoverage IMPLIES outcome = baseline_too_short_
  - _Preservation: count windows and long level windows unchanged_
  - _Requirements: 1.6, 1.7, 2.5, 2.6, 2.7, 3.1, 3.2_

- [x] 3. Restart at close, closing bin counts, level none without an open episode
  - Extend the generator in `zone/zone-update.testkit.ts`: runs with closes, baseline gaps and level families with bunched points.
  - Write **Property 1: Bug Condition** - Close restarts the zone (`*.property.test.ts` next to `zone/step.ts`)
    - At the closing bin: every detecting CUSUM is 0, `lastZeroBin` = closing bin, level none, and the bin counts below the threshold for criterion 4.
    - Run on UNFIXED code first: expect FAILURE (closing bin published watch or confirmed, CUSUMs held).
  - Write **Property 2: Bug Condition** - Level implies an open episode
    - Level watch or confirmed implies an open episode in the result. After a zone's first episode closes, no later bin has a level other than none unless a new episode opened from new evidence.
    - Run on UNFIXED code first: expect FAILURE.
  - Write the two-block recovery example: two device families in two blocks reach the cap, the episode recovers and closes, four bins have no baseline, then baselines return with negative evidence. Expect no new episode and closing bin level none. Document the counterexample from unfixed code (reopens confirmed).
  - Write **Property 5: Preservation** - Open episodes unchanged
    - With an open episode and closing criteria unmet, evidence, P(outage), dark share, attribution test, windows, freeze, gate, criteria 2 and 7 are equal to the observed unfixed output. Late replay inside the window gives the same restart and level. Must PASS before and after.
  - Implement:
    - New helper in `onset/cusum.ts` that restarts a CUSUM at 0 with `lastZeroBin` = closing bin.
    - `levels/episode.ts:98-105,126` and `zone/step.ts:108,138,148-152`: decide close, restart every detecting family, then recompute zone statistic, block statistics, supporting families and level. The closing bin counts for criterion 4.
    - `zone/device-family.ts:118-123` and `zone/level-family.ts:103-111`: held families read the restarted value.
    - `levels/levels.ts:45-53`: level is none whenever no episode is open.
  - Update `levels/episode.test.ts`: criterion 4 examples (closing bin counts) and the setting-name list.
  - Re-run the same tests: Property 1 and 2 now pass, Property 5 still passes.
  - Run the engine tests and `ree/adapter.test.ts`.
  - _Bug_Condition: isBugCondition(X) where X.episodeClosesInBin AND NOT X.restartedCusums, or NOT X.episodeOpen AND X.level IN {watch, confirmed}_
  - _Expected_Behavior: closing bin level none, detecting CUSUMs 0, lastZeroBin = closing bin; level above none implies open episode_
  - _Preservation: open episodes with unmet criteria, late replay, Iberia and reference detection_
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 3.3, 3.4, 3.5_

- [x] 4. Simulation regression test
  - In `scripts/build-catalog/simulation.test.ts`, run the zones through `runZoneWindow` with `keepStateAt`.
  - Assert: no episode opens in a bin where no detecting family's CUSUM rose. In zones whose first episode closes before scenario end, no later bin has a level other than none.
  - Expect failure on 12 of 14 zones on unfixed code (check with `git stash` of the engine changes only if needed, or note the counterexample from task 3). It passes now.
  - Run the engine tests and `ree/adapter.test.ts`, plus this one test file.
  - _Requirements: 1.1, 1.3, 1.4, 1.5, 2.1, 2.3, 2.4_

- [x] 5. Calibration, docs and catalogue
  - Run `npm run validate`. Confirm the reference gate: 1250 passes, 0 failures.
  - Copy `calibration.factor` from `validation/scoreboard.json` digit for digit to `onsetCalibrationFactor.value` in the settings file. Rewrite its note from that run's figures. Forecast: 4.0 becomes 3.7469120328392957.
  - Run `npm run validate` again. `calibration.matchesCommitted` must be true.
  - Edit `docs/METHOD.md`: add the settings-table row and the "assumptions together" bullet for `sameDayMinCoverage`, after `sameDayMinBins`; update the calibration section figures (the sentence "The calibration factor rests on saturation" stays); add one decision line for this fix.
  - Run `npm run build:catalog` once.
  - Check lines 559 and 561 of the generated statistics table: 28173.5 and 0.063.
  - Run the engine tests and `ree/adapter.test.ts`.
  - _Requirements: 2.8, 3.4, 3.6_

- [x] 6. Final check and report
  - Run `npm run lint`, `npm run typecheck` and `npm test`. Fix failures caused by this work.
  - Confirm no file touched passes 150 lines, `reference/` is unchanged, and nothing is committed.
  - Write the final report, at most 30 lines: changed files, new calibration factor, `matchesCommitted`, the line 559/561 check, the counterexamples found on unfixed code, reference gate result, and lint, typecheck and test results.
  - _Requirements: 3.3, 3.4, 3.5, 3.6_
