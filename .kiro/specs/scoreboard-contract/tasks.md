# Implementation Plan

- [x] 1. Write the failing reader tests that show the bug
  - Add to `packages/catalog-types/src/scoreboard.test.ts` a test that reads `validation/scoreboard.json` from disk and expects `ok: true`, 13 events, 9 ablation rows and the three false-alarm groups. Add a broken-group example: `falseAlarmsWatch.rate` as a string must give path `headline.falseAlarmsWatch.rate`.
  - Add `packages/catalog-types/src/scoreboard.property.test.ts`: an engine-shaped file with arbitrary finite figures is accepted and every Fact keeps its certainty; a file with one broken field returns that field's path.
  - Run only `packages/catalog-types` tests. The new tests must fail now, with `headline.falseAlarmsWatch` as the first path, and the old tests must pass.
  - _Requirements: 1.1, 2.1, 2.4, 3.1_

- [x] 2. Fix the reader in `packages/catalog-types/src/`
  - Split into `scoreboard.ts` (types, `readScoreboardFile`), `scoreboard-checks.ts` (record, Fact and group checks that return the first broken path) and `scoreboard-view.ts` (builds the view from the engine file or the old file). Each file at most 150 lines.
  - The view has `headline` (groups kept whole), `events`, `ablation`, `accounting`, `verdict`, `creditLines`. Engine paths: `detector.detector.events`, `detector.ablation`, `detector.detector.accounting`, `falseAlarmVerdict`. The old shape (`detection.rows`, `detection.ablation`, `controls`) still maps to the same view. Never throw, never turn a missing value into 0.
  - Run only `packages/catalog-types` tests: the new and old tests pass.
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 2.4, 3.1, 3.2_

- [x] 3. Write the failing page test
  - In `apps/web/src/pages/ScoreboardPage.test.tsx`, read the committed `validation/scoreboard.json` from disk, pass it through the reader and render the page. Derive from the file the count of events with highest level confirmed and expect the page to show it; expect `puertorico` and `bangladesh` (missed) and `cuba` (watch only) by name; expect `falseAlarmVerdict.statement` verbatim; expect a null delay to show the absent text and never 0.
  - Run only this web test file. It must fail now.
  - _Requirements: 1.4, 1.5, 2.5, 2.6, 2.7, 2.8_

- [x] 4. Fix the page in `apps/web/src/scoreboard/` and `pages/ScoreboardPage.tsx`
  - Update `HeadlineFigures.tsx` to render the groups (rate with upper limit, alarms of zone-hours, flags in words), the Facts with their certainty, the verdict statement as written, and control zone-hours. Add `EventRows.tsx` (one row per event with zones, highest level, delay to each level, kind) and `MissedEvents.tsx` (missed and watch-only events with the same weight as confirmed ones). Update the ablation table and control accounting to read `ablation` and `accounting`. Add `absent()` to `words.ts`. Keep the order: headline, events, missed, ablation, accounting, credits. Source files at most 150 lines. Fix the old web tests that read `file.detection` or `file.controls` so that they use the view.
  - Run only the web tests of the scoreboard: the new test and the old ones pass.
  - _Requirements: 1.4, 1.5, 2.5, 2.6, 2.7, 2.8, 3.3, 3.4_

- [x] 5. Check that nothing outside the allowed paths changed
  - Run `git status --short` and `git diff --stat`. Only `packages/catalog-types/src/scoreboard*.ts`, `apps/web/src/scoreboard/`, `apps/web/src/pages/ScoreboardPage*` and `.kiro/specs/scoreboard-contract/` may differ. `scripts/validate`, `packages/engine` and `validation/scoreboard.json` must show no change. Confirm each new or changed source file has at most 150 lines. No commit.
  - _Requirements: 3.5_

- [x] 6. Full check, build, and look at the page
  - Run once: `npm run lint`, `npm run typecheck`, `npm test`, and the web tests. Fix only failures caused by this change.
  - Run `npm run build`, open the scoreboard page in the built site (serve the build output and fetch or open `/scoreboard`), and report what it shows: the headline figures, the verdict statement, the confirmed count, the missed and watch-only events by name, the ablation rows and the accounting. State if the page cannot be opened and why.
  - _Requirements: 2.1, 2.5, 2.6, 2.8_
