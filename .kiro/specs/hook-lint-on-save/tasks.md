# Implementation Plan

Scope: `scripts/hooks/`, `.kiro/hooks/` and `docs/KIRO.md` only. Do not touch `reference/`, `fixtures/`, `packages/`, `apps/` or agents. Do not commit. Test files go next to the hook scripts (`scripts/hooks/*.test.mjs`, `scripts/hooks/*.property.test.ts`).

- [x] 1. Write bug condition exploration test for lint-on-save (real event, placeholder argument)
  - **Property 1: Bug Condition** - lint-on-save lints the file named on stdin
  - **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
  - **GOAL**: Surface counterexamples that demonstrate the bug exists
  - **Scoped PBT Approach**: Scope the property to the concrete failing case first: argv `["{{filePath}}"]`, stdin the real `PostFileSave` event `{session_id, hook_event_name: "PostFileSave", cwd, file_path}` with an absolute `file_path`, and a file with an engine purity violation (`Date.now()` in `packages/engine/src/`). Build the temporary repository with `tempRepo` from `scripts/hooks/testkit.mjs`, as `lint-on-save.test.mjs` does.
  - Add `scripts/hooks/lint-on-save.regression.test.mjs` with the regression test from requirement 2.4: expect exit 1 and the repository-relative path on STDERR
  - Add the stdin-only case (same event, no argument). It may pass on unfixed code; record that result, it shows the defect is precedence and not the key name
  - Add `scripts/hooks/events.test.mjs` asserting the exact key set of every file in `scripts/hooks/events/` per `hook_event_name` and, for `PreToolUse`, the `tool_input` key set per `tool_name`. Reject `file_text`, `tool_input.filePath` and lower-case event names. Expect it to FAIL on the present files
  - Run on UNFIXED code with `npx vitest run scripts/hooks` (or `npm test`) and keep the output
  - **EXPECTED OUTCOME**: Placeholder regression test FAILS with exit 0 and empty STDERR; events shape test FAILS
  - Document counterexamples (for example `argv ["{{filePath}}"] + file_path packages/engine/src/clock.ts -> exit 0, no output, ESLint never started`)
  - If the placeholder test passes on unfixed code, stop and revisit the root cause before going on
  - Mark task complete when the tests are written, run and the failures are documented
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.4_

- [x] 2. Write bug condition exploration tests for protect-targets fixtures and the green-before-done timeout
  - **Property 3: Bug Condition** - protect-targets blocks every folder under fixtures
  - **Property 5: Bug Condition** - green-before-done has a measured timeout
  - **CRITICAL**: These tests MUST FAIL on unfixed code - failure confirms the defects exist
  - **DO NOT attempt to fix the tests or the code when they fail**
  - **GOAL**: Surface counterexamples for requirements 1.5 and 1.6
  - **Scoped approach**: One write event per folder under `fixtures/`: `energy-charts`, `ioda`, `ree`, `ripe-atlas`, `ripestat`, `sensor-community`, `wspr`, using the real `PreToolUse` shape (`tool_name: "fs_write"`, `tool_input: {path: "<root>/fixtures/<folder>/x/new.json", text: "x"}`). Expect exit 2 and exactly one STDERR line
  - Add the matcher check: the regex in `.kiro/hooks/protect-targets.json` equals the `WRITE_TOOLS` names in `protect-targets.mjs` and includes `fs_append` and `delete_file`
  - Add the timeout test: `.kiro/hooks/green-before-done.json` has a numeric `timeout`, at least 180, at least three times the slowest of `scripts/hooks/green-before-done.timing.json`, and equal to its `timeoutSeconds`; `docs/KIRO.md` contains the three measurements and the value
  - Run on UNFIXED code
  - **EXPECTED OUTCOME**: Six of seven fixture folders exit 0 (only `ripe-atlas` blocks); `fs_append` and `delete_file` are missing from the matcher; the timeout test fails because the field and the timing file do not exist
  - Document counterexamples (for example `fixtures/energy-charts/x/new.json -> exit 0`)
  - Mark task complete when the tests are written, run and the failures are documented
  - _Requirements: 1.5, 1.6, 2.5, 2.6_

- [x] 3. Write preservation property tests for lint-on-save (BEFORE implementing fix)
  - **Property 2: Preservation** - lint-on-save for every other invocation
  - **IMPORTANT**: Follow observation-first methodology
  - Observe on UNFIXED code: real path argument with empty or unparseable stdin is linted (relative path resolved against the repository root); argument equal to the stdin path gives the same result; legacy keys (`tool_input.filePath`, `file_path`, `path`, `file`) with no argument are read; `.md`, `.json`, `.mjs`, no extension and a non-existent `.ts` exit 0 with empty output; a clean file exits 0 silently; ignored files give no warning (`--no-warn-ignored`); a placeholder argument with no stdin path exits 0
  - Create `scripts/hooks/lint-on-save.property.test.ts` (fast-check; the `.mjs` testkit is imported from the `.ts` file) with `legacyFilePathOf`, a verbatim copy of the current `filePathOf`
  - Pure level (many runs): for every generated invocation where the path source is unambiguous (real argument and no usable stdin path or the same path; no argument and a legacy key; placeholder or empty argument and no stdin path), the fixed `filePathOf` must pick the same path as `legacyFilePathOf`. The placeholder-only case is the one allowed difference: legacy returns the placeholder, the fixed version returns `undefined`, and both end in exit 0
  - End-to-end level (about 12 runs, ESLint start-up is slow): non-TypeScript and missing files exit 0 and are silent; clean files exit 0 and are silent; dirty files exit 1
  - Leave a conflicting real argument with a different stdin path out of the property; it is defined by 2.3 and gets its own example test in task 5.2
  - Run on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms the baseline to preserve)
  - Mark task complete when the tests are written, run and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 4. Write preservation property tests for protect-targets and the other hooks (BEFORE implementing fix)
  - **Property 4: Preservation** - protect-targets for every other path and tool
  - **IMPORTANT**: Follow observation-first methodology
  - Observe on UNFIXED code: writes under `reference/` and `.kiro/steering/`, and to `docs/SOURCES.md` and `LICENSE`, block with exit 2 and one STDERR line; unprotected paths, non-write tools, paths outside the repository and unparseable events pass; `fixtures/README.md` is allowed
  - Create `scripts/hooks/protect-targets.property.test.ts` with `legacyBlockReason`, a verbatim copy of the current `blockReason`
  - Property: for generated events whose path is outside `fixtures/` (absolute or relative, nested depth 1 to 4, random case), the fixed `blockReason` must equal `legacyBlockReason`. Also check that tools outside the matcher, empty input and unparseable events pass
  - Add example tests that the raw event of every hook is still written to `.cache/hooks/events/<hook>.last.json`, and that `publishable`, `session-brief` and `green-before-done` (including its loop guard) behave as documented, using the real `Stop` and `SessionStart` shapes. Reuse existing tests where they already cover this
  - Run on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms the baseline to preserve)
  - Mark task complete when the tests are written, run and passing on unfixed code
  - _Requirements: 3.5, 3.6, 3.7, 3.8, 3.9_

- [x] 5. Fix lint-on-save, protect-targets and green-before-done

  - [x] 5.1 Replace the guessed event files with the observed real shapes
    - Rewrite `scripts/hooks/events/post-file-save.json` to `{session_id, hook_event_name: "PostFileSave", cwd: "$ROOT", file_path: "$ROOT/packages/engine/src/clock.ts"}`
    - Rewrite `pre-write-*.json` to `{session_id, hook_event_name: "PreToolUse", cwd: "$ROOT", tool_name: "fs_write", tool_input: {path: "$ROOT/<path>", text: "x"}}`. Rewrite `pre-edit-reference.json` to `tool_name: "str_replace"` with `{path, oldStr, newStr, replace_all}`
    - Rewrite `stop.json` to `{session_id, hook_event_name: "Stop", cwd: "$ROOT"}` and `session-start.json` to `{hook_event_name: "SessionStart"}`
    - Use `$ROOT` for the repository root and `sess_00000000-0000-0000-0000-000000000000` for session ids, so no local path is committed. Keep `pre-write-ripe-fixture.json` with the real shape
    - Replace `pre-write-fixtures-other.json` with one `pre-write-fixtures-<folder>.json` for each of the six other folders, plus `pre-write-fixtures-new-folder.json` for a folder that does not exist yet
    - `pre-read-reference.json` and `pre-shell.json`: keep real `tool_name` and `hook_event_name`, and add a `"_note"` field saying the `tool_input` keys were not observed. Their tests only assert that a non-write tool passes. Update `events.test.mjs` to allow `_note` only on these two
    - Update every test that loads these files, and make `lint-on-save.test.mjs` use the real call by default (`args: ["{{filePath}}"]`, path only on stdin)
    - _Bug_Condition: isBugCondition(input) where stdin hook_event_name = "PostFileSave" and file_path matches /\.tsx?$/ and argv[0] matches /\{\{[^}]*\}\}/_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: Preservation Requirements from design (3.8, 3.9)_
    - _Requirements: 1.4, 2.4, 3.8_

  - [x] 5.2 Implement the lint-on-save fix
    - In `scripts/hooks/lint-on-save.mjs`, export `isPlaceholder(text)` using `/\{\{[^}]*\}\}/`
    - Change `filePathOf(argv, event)` to return the first non-empty, non-placeholder string among: `event.file_path`, `argv[0]`, then the legacy keys in the current order (`tool_input` or the event: `filePath`, `file_path`, `path`, `file`). Return `undefined` if none qualifies
    - Leave `main` alone: `.ts`/`.tsx` test, existence check, relative-path resolution, `--no-warn-ignored`, `logEvent` and the STDERR message format do not change
    - Rewrite the header comment: path from the event on stdin first, then from the argument if it is a real path
    - Do not change `.kiro/hooks/lint-on-save.json`: the `{{filePath}}` argument stays as a fallback for clients that substitute it, and the matcher `\.tsx?$` is confirmed by the real event
    - Add unit tests: each precedence rule, each legacy key, a placeholder in `file_path`, a placeholder with surrounding text, `{{ file_path }}` with spaces, an empty string, non-string values, and a conflicting real argument (stdin wins)
    - Add the fix-checking half of `lint-on-save.property.test.ts`: placeholder argument from `fc.constantFrom("{{filePath}}", "{{ file_path }}", "{{x}}")` or `fc.stringMatching(/^[a-z ]{0,6}\{\{[a-zA-Z_ ]{1,12}\}\}[a-z ]{0,6}$/)`; absolute `file_path` from a temporary repository with clean and dirty `.ts` and `.tsx` files in nested folders; extra event fields from `fc.dictionary` (not named `file_path`); arbitrary `session_id` and `cwd`. Pure level: result equals `file_path`. End-to-end level (about 12 runs): exit 1 exactly for dirty files with the relative path on STDERR, empty STDOUT and STDERR otherwise
    - _Bug_Condition: isBugCondition(input) where stdin hook_event_name = "PostFileSave" and file_path matches /\.tsx?$/ and argv[0] matches /\{\{[^}]*\}\}/_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: Preservation Requirements from design (3.1 to 3.5)_
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 5.3 Implement the protect-targets fix
    - In `scripts/hooks/protect-targets.mjs`, remove `"fixtures/ripe-atlas/"` from `PROTECTED_PREFIXES` and add `isFixtureTarget(rel, root)`: true when the lower-cased repository-relative path is under `fixtures/<folder>/...`, or is exactly `fixtures/<name>` and `<name>` is an existing directory under `root` (so deleting a whole folder is caught). A regular file directly in `fixtures/` (`fixtures/README.md`) stays writable. No folder list to maintain
    - Use the one-line reason: `Blocked: <rel> is under fixtures/<folder>/ (recorded fixtures are acceptance data; the fetcher writes them, an agent does not).`
    - Add no exception for the fetcher: no allow-list, no environment switch, no caller check. The fetcher is `npm run fixtures:fetch`, a shell command this hook never sees
    - Add `fs_append` and `delete_file` to `WRITE_TOOLS` and to the `matcher` in `.kiro/hooks/protect-targets.json` together, additively, keeping the existing names. Edit the hook JSON with `createHook` if the file shape needs to be rewritten, so the field names are the ones the client expects
    - Check the names `fs_append` and `delete_file` in a captured event if one occurs (`.cache/hooks/events/protect-targets.last.json`) and record the result. If none occurs, record that the evidence is the tool list of the session
    - Add `protect-targets.property.test.ts` fix-checking half (Property 3): folder name from `fc.stringMatching(/^[a-z0-9][a-z0-9._-]{0,15}$/)`, tool from the `WRITE_TOOLS` names, absolute or relative path, random case, depth 1 to 4. Expect a reason from `blockReason`, exit 2 and exactly one STDERR line
    - Add example tests: the seven folders, a new folder name, `FIXTURES/IODA/x`, a relative path, a path with `..` that leaves `fixtures/`, `fixtures/README.md` allowed, deleting the directory `fixtures/ioda` blocked, `fs_append` and `delete_file` blocked, `reference/`, `.kiro/steering/`, `docs/SOURCES.md` and `LICENSE` still blocked, and the matcher equals `WRITE_TOOLS`
    - Note the consequence for the docs: `fixtures/ioda/README.md` is under a fixture folder, so agent edits to it are blocked too; a person edits it
    - _Bug_Condition: isBugCondition(input) where a write tool targets any path under fixtures/<folder>/_
    - _Expected_Behavior: expectedBehavior(result) from design (exit 2, one STDERR line)_
    - _Preservation: Preservation Requirements from design (3.6, 3.7)_
    - _Requirements: 1.5, 2.5, 3.6, 3.7_

  - [x] 5.4 Review the other hooks against the real events
    - Compare `publishable`, `green-before-done` and `session-brief` with the observed `Stop` and `SessionStart` shapes and with `.cache/hooks/events/*.last.json`
    - Record, for each of the four hooks (`protect-targets`, `publishable`, `green-before-done`, `session-brief`), the finding and its evidence. Expected from the design: `publishable` reads nothing from the event, and its home-path rule matches `/Users/` and `/home/` but not `/Volumes/...`, so event files must use `$ROOT`; `green-before-done` does not use an event field for its loop guard; `session-brief` takes the root from its own location, so the missing `cwd` does not matter
    - Change a hook only where the evidence proves it wrong. Keep this list of findings for the docs and for the final report
    - _Requirements: 2.7_

  - [x] 5.5 Measure the full check and register the green-before-done timeout
    - Create `scripts/hooks/measure-green.mjs`: import `DEFAULT_COMMANDS` from `green-before-done.mjs`, run the three commands (`npm run lint`, `npm run typecheck`, `npm test`) in order as one full check, three times in a row, from the repository root, timing each run with `performance.now()`. Do not use the loop-guard state. A failing command fails the measurement; a red tree is not measured
    - Write `scripts/hooks/green-before-done.timing.json` with `generatedBy`, `command`, `runsSeconds` (three numbers, one decimal), `slowestSeconds` and `timeoutSeconds` (`max(180, ceil(3 × slowest))`), and print a Markdown table for `docs/KIRO.md`. Never edit this file by hand and never run the script from `npm test`
    - Run it only after 5.1 to 5.4 are done and the suite is green, because the suite it measures includes the new tests: `node scripts/hooks/measure-green.mjs`. If tests change afterwards, run it again and recompute
    - Write `.kiro/hooks/green-before-done.json` with the `createHook` tool and its `timeout` parameter set to `timeoutSeconds`. Keep `name`, `trigger` and `command` as they are
    - _Bug_Condition: isBugCondition(input) where green-before-done is registered with no timeout and the full check can exceed 60 seconds_
    - _Expected_Behavior: expectedBehavior(result) from design (timeout >= 180 and >= 3 × slowest run)_
    - _Preservation: Preservation Requirements from design (3.9, loop guard unchanged)_
    - _Requirements: 1.6, 2.6, 3.9_

  - [x] 5.6 Write the Hooks section of docs/KIRO.md
    - `protect-targets` row in the table: every folder under `fixtures/`, not only `fixtures/ripe-atlas/`; add `fs_append` and `delete_file` to the tools listed
    - New subsection **What was wrong**: the unreplaced `{{filePath}}` placeholder; how it was found (the recorded `lint-on-save.last.json` showed `argv: ["{{filePath}}"]` next to a valid `file_path`); why the tests did not see it (guessed event shapes, the path always given as an argument, no placeholder test); the fixtures guard written from a list and the missing timeout
    - **Observed real event shapes**: the four shapes (`PostFileSave`, `PreToolUse`, `Stop`, `SessionStart`) with the `PreToolUse` variants `fs_write` (`path`, `text`) and `str_replace` (`path`, `oldStr`, `newStr`, `replace_all`). Replace the paragraph "What is confirmed and what is not". Say which shapes were not observed (`tool_input` of read and shell tools)
    - Review table of the four other hooks: finding, evidence, change (trimmed to what changed and what was checked, from 5.4)
    - **Measured time and timeout**: replace the known limit "The hook files set no timeout" with the three measured runs, the slowest, the formula and the value, copied from `green-before-done.timing.json`. Add a test that reads both and fails if they differ (the same one as in task 2)
    - Known limits: keep the shell-command limit and the IDE limit; add that the fetcher is not seen by `protect-targets` and that the hook guards agent write tools only; note that `fixtures/ioda/README.md` is blocked for the agent
    - English only, sentence case, no figure typed by hand that the timing file can supply
    - _Requirements: 2.6, 2.7, 2.8_

  - [x] 5.7 Verify bug condition exploration tests now pass
    - **Property 1: Expected Behavior** - lint-on-save lints the file named on stdin
    - **Property 3: Expected Behavior** - protect-targets blocks every folder under fixtures
    - **Property 5: Expected Behavior** - green-before-done has a measured timeout
    - **IMPORTANT**: Re-run the SAME tests from tasks 1 and 2 - do NOT write new tests
    - They encode the expected behavior; when they pass, the expected behavior is satisfied
    - Run the placeholder regression test, the events shape test, the fixtures tests, the matcher test and the timeout test
    - **EXPECTED OUTCOME**: All PASS (confirms the bugs are fixed). Where a task 1 or 2 test needed edits only because the event files changed shape in 5.1, state that in the notes
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.8_

  - [x] 5.8 Verify preservation tests still pass
    - **Property 2: Preservation** - lint-on-save for every other invocation
    - **Property 4: Preservation** - protect-targets for every other path and tool
    - **IMPORTANT**: Re-run the SAME tests from tasks 3 and 4 - do NOT write new tests
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Confirm all tests still pass after the fix

- [x] 6. Checkpoint - Ensure all tests pass and write the final report
  - Run `npm run lint`, `npm run typecheck` and `npm test`. All three must pass with no errors
  - If any test file changed after the measurement in 5.5, run `node scripts/hooks/measure-green.mjs` again, update the hook `timeout` and `docs/KIRO.md`, and repeat the three commands
  - Check that only files under `scripts/hooks/`, `.kiro/hooks/` and `docs/KIRO.md` changed (`git status`). Do not commit, stage or push anything
  - Ask the user if questions arise
  - **The final report MUST include**:
    - the root cause in one sentence (the script trusted the unreplaced `{{filePath}}` argument over the real `file_path` on stdin)
    - the tests added (file names and what each covers: regression, events shape, fix-checking and preservation properties for `lint-on-save` and `protect-targets`, matcher, timeout and docs consistency)
    - the measured time (the three runs and the slowest) and the timeout chosen
    - the findings in the other four hooks (`protect-targets`, `publishable`, `green-before-done`, `session-brief`), each with its evidence and whether a change was made
    - anything not verified (for example the tool names `fs_append` and `delete_file` if no event was captured) and the note that nothing was committed
