# lint-on-save Hook Bugfix Design

## Overview

`lint-on-save` has printed nothing since it was switched on. The client runs the command `node scripts/hooks/lint-on-save.mjs "{{filePath}}"` without replacing the placeholder, and sends the real path on stdin as `file_path`. The script's `filePathOf` returns `argv[0]` whenever it is non-empty, so the literal text `{{filePath}}` becomes the path, fails the `.ts`/`.tsx` test and the script exits 0. The hook tests did not catch it because they use event shapes the client never sends.

The fix has six parts, all inside `scripts/hooks/`, `.kiro/hooks/` and `docs/KIRO.md`:

1. `lint-on-save.mjs` reads `file_path` from stdin first, ignores `{{...}}` arguments, and uses `argv` only as a fallback when it is a real path.
2. The event files in `scripts/hooks/events/` are replaced by the real shapes, and a shape test stops guessed shapes from coming back.
3. `protect-targets.mjs` guards every folder under `fixtures/` against agent writes.
4. `green-before-done.json` gets a `timeout` computed from three measured runs of the full check.
5. The other four hooks are reviewed against the real events. Findings go in `docs/KIRO.md`. A hook changes only where evidence proves it wrong.
6. Fix-checking and preservation are fast-check property tests in `*.property.test.ts`.

Results of the measurements are not known in advance. The tasks run them and write the numbers into a generated file; this design only fixes the procedure.

## Glossary

- **Bug_Condition (C)**: A `PostFileSave` invocation whose stdin `file_path` ends in `.ts` or `.tsx` and whose first argument is an unreplaced `{{...}}` placeholder.
- **Property (P)**: ESLint runs on `file_path`. If the file has problems, the hook exits 1 and STDERR names the repository-relative path.
- **Preservation**: Behaviour of every other invocation, as listed in requirements 3.1 to 3.9.
- **Placeholder**: Any string that contains `{{`, then any characters other than `}`, then `}}`.
- **Real path argument**: A non-empty `argv[0]` that is not a placeholder. It need not exist; existence is checked later (3.2).
- **filePathOf(argv, event)**: Exported function in `scripts/hooks/lint-on-save.mjs` that picks the file to lint.
- **blockReason(event, root)**: Exported function in `scripts/hooks/protect-targets.mjs` that returns the reason a write is blocked, or `undefined`.
- **Real event**: An event as the client sends it, observed in `.cache/hooks/events/<hook>.last.json`.
- **Full check**: The three commands `green-before-done` runs in order: `npm run lint`, `npm run typecheck`, `npm test`.

## Bug Details

### Bug Condition

The bug manifests when the client leaves `{{filePath}}` unreplaced in the command. `filePathOf` treats any truthy `argv[0]` as authoritative and never reads the event, so a placeholder hides the valid path in `file_path`. A second defect hides behind it: even without the argument, the fallback reads `tool_input` and the keys `filePath`, `file_path`, `path`, `file` from the event itself or from `tool_input`, which happens to work for the top-level `file_path`, but no test ever exercised that shape.

**Formal Specification:**

```
FUNCTION isBugCondition(X)
  INPUT: X of type HookInvocation { argv, stdinEvent }
  OUTPUT: boolean

  RETURN X.stdinEvent.hook_event_name = "PostFileSave"
         AND typeof X.stdinEvent.file_path = "string"
         AND X.stdinEvent.file_path matches /\.tsx?$/
         AND X.argv[0] matches /\{\{[^}]*\}\}/
END FUNCTION
```

```
FUNCTION expectedBehavior(result, X)
  INPUT: result of type { exitCode, stdout, stderr, eslintRunOn }, X of type HookInvocation
  OUTPUT: boolean

  file ← X.stdinEvent.file_path
  RETURN result.eslintRunOn = file                       // when the file exists
         AND (hasLintProblems(file)
                IMPLIES result.exitCode = 1
                        AND result.stderr contains relativeToRepoRoot(file))
         AND (NOT hasLintProblems(file) IMPLIES result.exitCode = 0 AND result.stderr = "")
END FUNCTION
```

### Examples

- Real event: argv `["{{filePath}}"]`, stdin `{"hook_event_name":"PostFileSave","file_path":"<root>/packages/engine/src/clock.ts", ...}`, and the file calls `Date.now()`. Current: exit 0, no output. Expected: exit 1, STDERR starts with `ESLint reports problems in packages/engine/src/clock.ts:` and carries the `no-restricted-properties` finding.
- Same event, clean `.ts` file. Current and expected: exit 0, no output.
- argv `["{{ file_path }}"]` (spaces inside), `.tsx` file with a problem. Expected: linted, exit 1.
- argv `["{{filePath}}"]`, stdin `file_path` is `notes.md`. Current and expected: exit 0, ESLint not run (3.1). Not a bug case.
- argv `["packages/engine/src/clock.ts"]`, stdin empty. Current and expected: linted (3.4, relative path resolved against the repository root). Not a bug case.
- argv `["{{filePath}}"]`, stdin empty or unparseable. Expected: exit 0 without running ESLint (3.5).

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**

- A path that is not `.ts` or `.tsx` exits 0 without running ESLint (3.1).
- A path to a file that does not exist exits 0 without running ESLint (3.2).
- A clean file exits 0 with no output, and files ESLint ignores give no warning, because `--no-warn-ignored` stays (3.3).
- A relative path resolves against the repository root (3.4).
- An unparseable event never blocks (3.5).
- `protect-targets` keeps blocking `reference/`, `.kiro/steering/`, `docs/SOURCES.md` and `LICENSE`, and keeps allowing unprotected paths, non-write tools and paths outside the repository (3.6, 3.7).
- Every hook still writes its last raw event to `.cache/hooks/events/<hook>.last.json` (3.8).
- `publishable`, `session-brief` and `green-before-done`, including its loop guard, behave as documented (3.9).

**Scope:**

The precedence change is deliberate (2.3), so it is the one place where "not buggy" input can legitimately give a different result: a real path argument that disagrees with a different `file_path` on stdin. The preservation property therefore ranges over invocations where the choice of source cannot matter:

- argv is a real path and stdin has no usable path, or has the same path;
- argv is empty or absent and stdin has a path (any of the legacy keys);
- stdin is empty, not an object, or has no path, and argv is a placeholder or empty;
- the resolved file is not `.ts`/`.tsx` or does not exist.

Behaviour for a real argument that conflicts with a different stdin path is defined by 2.3 (stdin wins) and has its own example test.

## Hypothesized Root Cause

The cause of the main defect is confirmed by the recorded event (`.cache/hooks/events/lint-on-save.last.json`: `argv: ["{{filePath}}"]`, stdin with top-level `file_path`). The rest are the reasons the tests did not see it.

1. **Argument trusted over the event.** `if (argv[0]) return argv[0];` in `filePathOf`. A placeholder is truthy. Confirmed.
2. **Hook file assumes substitution.** `.kiro/hooks/lint-on-save.json` passes `"{{filePath}}"`. The client does not substitute it for command actions. The fix is in the script, not the hook file. Leave the argument in place as a fallback for clients that do substitute it.
3. **Guessed event shapes.** `scripts/hooks/events/post-file-save.json` uses `tool_input.filePath`; `pre-write-*.json` use `hook_event_name: "preToolUse"` and `tool_input.file_text`. The tests passed the path as `args: [absolutePath]`, so the argument path always won and the real stdin shape was never the deciding input.
4. **No regression test for the placeholder.** No test ever passed `{{filePath}}`.
5. **Fixture guard written from a list, not a rule.** `PROTECTED_PREFIXES` names `fixtures/ripe-atlas/` only, although `fixtures/` holds seven folders of acceptance data (`energy-charts`, `ioda`, `ree`, `ripe-atlas`, `ripestat`, `sensor-community`, `wspr`).
6. **Client default timeout not considered.** `.kiro/hooks/green-before-done.json` has no `timeout`; `docs/KIRO.md` listed this as an open limit.

## Correctness Properties

Property 1: Bug Condition - lint-on-save lints the file named on stdin

_For any_ invocation where the bug condition holds (a `PostFileSave` event whose `file_path` is an existing `.ts` or `.tsx` file, with a placeholder as the first argument and any extra fields in the event), the fixed `lint-on-save` SHALL run ESLint on `file_path`, exit 1 with the repository-relative path on STDERR when the file has lint problems, and exit 0 with no output when it has none.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

Property 2: Preservation - lint-on-save for every other invocation

_For any_ invocation where the bug condition does NOT hold and the source of the path is unambiguous (see Scope), the fixed `lint-on-save` SHALL resolve the same path as the original and produce the same exit code and output, preserving the skip rules for non-TypeScript and missing files, the silence on clean and ignored files, the resolution of relative paths and the pass on unparseable events.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**

Property 3: Bug Condition - protect-targets blocks every folder under fixtures

_For any_ write tool in the matcher and any path under `fixtures/` that has a folder name (the seven existing ones and any folder name added later, absolute or relative, any letter case), the fixed `blockReason` SHALL return a reason, and the script SHALL exit 2 with exactly one line on STDERR.

**Validates: Requirements 2.5**

Property 4: Preservation - protect-targets for every other path and tool

_For any_ event that is not a write under a folder of `fixtures/`, the fixed `blockReason` SHALL return the same result as the original: block under `reference/`, `.kiro/steering/`, and for `docs/SOURCES.md` and `LICENSE`; allow unprotected paths, non-write tools, paths outside the repository and unparseable events.

**Validates: Requirements 3.5, 3.6, 3.7**

Property 5: Bug Condition - green-before-done has a measured timeout

For the hook file `.kiro/hooks/green-before-done.json` and the recorded measurements, the registered `timeout` SHALL be at least 180 seconds and at least three times the slowest of the three recorded runs, and `docs/KIRO.md` SHALL state the same three measurements and value.

**Validates: Requirements 2.6, 2.8**

## Fix Implementation

### Changes Required

**File**: `scripts/hooks/lint-on-save.mjs`

**Function**: `filePathOf(argv, event)`

**Specific Changes**:

1. **Path precedence.** Return the first of these that is a non-empty string and not a placeholder:
   1. `event.file_path` (the real shape).
   2. `argv[0]`.
   3. The legacy keys already read today, in the same order: `tool_input` (or the event) keys `filePath`, `file_path`, `path`, `file`. This keeps the existing test "reads the path from the event when no argument is given" valid and costs nothing.
   If none qualifies, return `undefined`.
2. **Placeholder test.** Export `isPlaceholder(text)` using `/\{\{[^}]*\}\}/`. It applies to every candidate, so a placeholder in `file_path` is also ignored. Nothing else about the path is validated here; `.ts`/`.tsx`, existence and resolution stay in `main`, unchanged.
3. **No other change in `main`.** `logEvent`, `--no-warn-ignored`, the relative-path resolution and the STDERR message format stay as they are.
4. **Header comment.** Rewrite it: the path comes from the event on stdin first, then from the argument if it is a real path.

`.kiro/hooks/lint-on-save.json` does not change. The `matcher` `\.tsx?$` is tested against the file path by the client; the real event confirms it fires.

**File**: `scripts/hooks/protect-targets.mjs`

**Function**: `blockReason(event, root)`

**Specific Changes**:

1. **One rule for fixtures.** Remove `"fixtures/ripe-atlas/"` from `PROTECTED_PREFIXES` and add `isFixtureTarget(rel, root)`. It returns true when the lower-cased repository-relative path is `fixtures`, or starts with `fixtures/` and has at least two more characters after a second separator (`fixtures/<folder>/...`), or is exactly `fixtures/<name>` and `<name>` is an existing directory under `root` (so deleting a whole folder is caught). A regular file directly in `fixtures/`, such as `fixtures/README.md`, stays writable. Any folder added later is covered with no list to update.
2. **Reason text.** For fixtures: `Blocked: <rel> is under fixtures/<folder>/ (recorded fixtures are acceptance data; the fetcher writes them, an agent does not).` It stays one line.
3. **No exception for the fetcher.** The fetcher is `npm run fixtures:fetch`, a shell command. It is not a write tool, so this hook never sees it. The code carries no allow-list, no environment switch and no caller check.
4. **`WRITE_TOOLS`.** See the review below: add `fs_append` and `delete_file`. The regex in the code and the `matcher` in `.kiro/hooks/protect-targets.json` change together; a test compares the two.
5. **Consequence to document.** `fixtures/ioda/README.md` is under a fixture folder, so agent edits to it are blocked too. That is intended by "every folder"; a person edits it.

**File**: `.kiro/hooks/green-before-done.json`

**Specific Changes**:

1. **Add `timeout`.** The value is `max(180, ceil(3 × slowest))` seconds of the three measurements. Write the file with the `createHook` tool and its `timeout` parameter, so that the field name and position are the ones the client expects, instead of guessing them. Keep `name`, `trigger` and `command` as they are.

**File**: `scripts/hooks/measure-green.mjs` (new) and `scripts/hooks/green-before-done.timing.json` (generated)

**Specific Changes**:

1. **Procedure.** The script runs the three commands of `DEFAULT_COMMANDS` (imported from `green-before-done.mjs`) in order, as one full check, three times in a row, each from the repository root. It times each run with `performance.now()` and does not use the loop-guard state, so the guard cannot skip a run. A failing command fails the measurement; a red tree is not measured.
2. **Output.** It writes `scripts/hooks/green-before-done.timing.json`: `generatedBy`, `command`, `runsSeconds` (three numbers, one decimal), `slowestSeconds`, `timeoutSeconds` (`max(180, ceil(3 × slowest))`), and prints a Markdown table for `docs/KIRO.md`. The file name is not under `reference/` and is not edited by hand.
3. **Run it in the task, not in advance.** It runs once the other fixes are in, because the suite it measures includes the new tests. If those tests change later and slow the suite, the measurement is repeated and the timeout recomputed.
4. **Keep the check cheap.** Task authors run it with `node scripts/hooks/measure-green.mjs`; it is never part of `npm test`.

**File**: `scripts/hooks/events/` (real shapes)

**Specific Changes**:

1. **Rewrite to the observed shapes.** `$ROOT` stays as the placeholder for the repository root so no local path is committed, and session ids are fake (`sess_00000000-0000-0000-0000-000000000000`).

   | File | Shape |
   | --- | --- |
   | `post-file-save.json` | `{session_id, hook_event_name: "PostFileSave", cwd: "$ROOT", file_path: "$ROOT/packages/engine/src/clock.ts"}` |
   | `pre-write-*.json` | `{session_id, hook_event_name: "PreToolUse", cwd: "$ROOT", tool_name: "fs_write", tool_input: {path: "$ROOT/<path>", text: "x"}}` (absolute `path`, `text` instead of `file_text`) |
   | `pre-edit-reference.json` | `tool_name: "str_replace"`, `tool_input: {path, oldStr, newStr, replace_all}` (recorded in this session) |
   | `stop.json` | `{session_id, hook_event_name: "Stop", cwd: "$ROOT"}` |
   | `session-start.json` | `{hook_event_name: "SessionStart"}` |

2. **New cases.** `pre-write-fixtures-<folder>.json` for each of the six folders besides `ripe-atlas` (replacing `pre-write-fixtures-other.json`, which expects `wspr` to pass), plus `pre-write-fixtures-new-folder.json` for a folder that does not exist yet. `pre-write-ripe-fixture.json` stays, with the real shape.
3. **Events not yet observed.** `pre-read-reference.json` and `pre-shell.json` keep `tool_name` and `hook_event_name` in the real form. Their `tool_input` keys were not observed, so each file carries a `"_note"` field saying so. Their tests only assert that a non-write tool passes.
4. **Shape test.** `scripts/hooks/events.test.mjs` asserts the exact key set of every file in `events/`: top-level keys per `hook_event_name`, and for `PreToolUse` the key set of `tool_input` per `tool_name` where observed. It rejects `file_text`, `tool_input.filePath` and lower-case event names. A shape that was guessed cannot be added without changing this test.
5. **Tests that pass the path.** `lint-on-save.test.mjs` stops passing the path as `args` in the main flow: the default call is the real one (`args: ["{{filePath}}"]`, path only on stdin). Add the regression test from 2.4: the real event with `{{filePath}}`, a file with an engine purity violation, expect exit 1 and the relative path on STDERR.

### Review of the other four hooks against the real events

Each finding names its evidence. A hook changes only where the evidence proves it wrong.

| Hook | Real event | Finding | Change |
| --- | --- | --- | --- |
| `protect-targets` | `PreToolUse`: `tool_input.path` absolute, `cwd` set, `tool_name: "str_replace"` and `"fs_write"` observed | Shape matches the code (`tool_input.path`, absolute resolved against root). The fixtures guard is incomplete (1.5). The matcher names `fsAppend` and `deleteFile` but the tools offered to the agent are `fs_append` and `delete_file`; those two names would bypass the hook. Evidence for those two: the tool list of the session, not an observed event. | Fix fixtures. Add `fs_append` and `delete_file` to the regex and the matcher, additively. The task checks the names in a captured event if one occurs and records the result. |
| `publishable` | `Stop`: `{session_id, hook_event_name, cwd}` | The hook reads nothing from the event, so the shape cannot break it. The `cwd` contains spaces and the command is relative; the logged events show it runs. The home-path rule matches `/Users/` and `/home/`, so the new event files must use `$ROOT`; a path such as `/Volumes/...` would not be flagged. | None. Recorded as an observation only. |
| `green-before-done` | `Stop`: same as above, no `stop_hook_active` field | The loop guard uses its own state in `.cache/hooks/`, not an event field, so it does not depend on the event. The missing `timeout` is the defect (1.6). | `timeout` as above. |
| `session-brief` | `SessionStart`: `{hook_event_name}` only, no `cwd` | The script takes the root from its own location, not from the event, so the missing `cwd` does not matter. | None. |

### Documentation

**File**: `docs/KIRO.md`, section "Hooks"

1. **Table.** `protect-targets` row: every folder under `fixtures/`, not only `fixtures/ripe-atlas/`.
2. **What was wrong.** A new subsection: the placeholder, how it was found (the recorded `lint-on-save.last.json` showed `argv: ["{{filePath}}"]` next to a valid `file_path`), why the tests did not see it (guessed shapes, path always given as an argument), and the other two defects.
3. **Observed real event shapes.** The four shapes from the bugfix document, with the `PreToolUse` variants `fs_write` (`path`, `text`) and `str_replace` (`path`, `oldStr`, `newStr`, `replace_all`). Replace the paragraph "What is confirmed and what is not", which says the shapes were not captured.
4. **Review table.** The table above, trimmed to what changed and what was checked.
5. **Timeout.** Replace the known limit "The hook files set no timeout" with the three measurements, the slowest, the formula and the value, copied from `green-before-done.timing.json`. A test reads both and fails if they differ.
6. **Known limits.** Keep the shell-command limit and the IDE limit. Add: the fetcher is not seen by `protect-targets`; the hook guards agent write tools only.

## Testing Strategy

### Validation Approach

First surface the bug on the unfixed code with tests that use the real event, then verify the fix and preservation. The property tests are the main fix-checking and preservation check for `lint-on-save`. `protect-targets` and `green-before-done` are checked by properties and examples as listed.

### Exploratory Bug Condition Checking

**Goal**: Show the failure before the fix and confirm the root cause. If a test passes on the unfixed code, the hypothesis is wrong and must be revisited.

**Test Plan**: Write the regression test and the real-shape tests first, run `npm test` and keep the output. Then fix.

**Test Cases**:

1. **Placeholder regression**: real `PostFileSave` event, argv `["{{filePath}}"]`, file with a purity violation. Expect exit 1 (fails on unfixed code: exit 0, empty STDERR).
2. **Stdin-only**: same event with no argument. Expect exit 1 (passes on unfixed code only because of the fallback reading `file_path`; shows the failure is the precedence, not the key name).
3. **Fixture folders**: one write event per folder under `fixtures/`, expect exit 2 (fails for six of seven on unfixed code).
4. **Timeout**: the hook file has `timeout` of at least 180 and at least three times the slowest recorded run (fails: no field).
5. **Shape test** over `events/` (fails on the present files).

**Expected Counterexamples**:

- Placeholder case: exit 0 with empty output, ESLint never started.
- Fixtures: exit 0 for `fixtures/energy-charts/x/new.json` and the other five.
- Possible other causes if these do not fail: the client passes a different argument, or ESLint finds no config in the temporary repository. The existing tests already copy `eslint.config.ts` and link `node_modules`, so the second is ruled out.

### Fix Checking

**Goal**: For every input where the bug condition holds, the fixed hook behaves as specified.

**Pseudocode:**

```
FOR ALL X WHERE isBugCondition(X) DO
  result := lintOnSave_fixed(X)
  ASSERT expectedBehavior(result, X)
END FOR
```

**Property test** `scripts/hooks/lint-on-save.property.test.ts` (fast-check, run by `npm test`; vitest already includes `scripts/**/*.test.ts`):

- Generator for X: a placeholder argument from `fc.constantFrom("{{filePath}}", "{{ file_path }}", "{{x}}")` or `fc.stringMatching(/^[a-z ]{0,6}\{\{[a-zA-Z_ ]{1,12}\}\}[a-z ]{0,6}$/)`; a `file_path` from the files of a temporary repository (clean and dirty, `.ts` and `.tsx`, in nested folders), absolute; extra event fields from `fc.dictionary` (not named `file_path`); `session_id` and `cwd` arbitrary strings.
- Pure level (`filePathOf`, many runs): the result equals `file_path`.
- End-to-end level (spawns the script, `numRuns` about 12 because ESLint start-up is slow): exit code is 1 exactly for dirty files, STDERR contains the relative path when it is 1, and STDOUT and STDERR are empty otherwise.
- The temporary repository is built once in `beforeAll`, as `lint-on-save.test.mjs` does with `tempRepo`. `testkit.mjs` is imported from the `.ts` test; it is a plain `.mjs` module.

### Preservation Checking

**Goal**: For every input where the bug condition does not hold and the path source is unambiguous, the fixed hook gives the same result as the original.

**Pseudocode:**

```
FOR ALL X WHERE NOT isBugCondition(X) AND unambiguousSource(X) DO
  ASSERT lintOnSave_original(X) = lintOnSave_fixed(X)
END FOR
```

**Testing Approach**: Property-based, because the input space (argument forms, event shapes, extensions, missing files) is wide. The original is not kept as a second script. The test file holds `legacyFilePathOf`, a verbatim copy of the old function, and compares at the pure level for every generated input. The end-to-end level checks the observable outcome against a table derived from the preservation rules (non-TypeScript and missing files exit 0 and are silent; clean files exit 0; dirty files exit 1).

**Test Plan**: Run the preservation properties on the unfixed code first (they must pass), then after the fix.

**Test Cases**:

1. **Real path argument, no stdin path**: `fc.constantFrom` of repo-relative and absolute paths, stdin `""`, `"not json"`, `"[]"`, `"{}"`; same path chosen by both versions.
2. **Argument equals stdin path**: same result.
3. **Legacy keys only**: `tool_input.filePath`, `file_path`, `path`, `file`, no argument; same path.
4. **Skipped files**: `.md`, `.json`, `.mjs`, no extension, and non-existent `.ts`; exit 0, empty output.
5. **Placeholder with nothing else**: argument is a placeholder and stdin has no path; legacy returns the placeholder and skips, fixed returns `undefined` and skips; both exit 0.
6. **`protect-targets` preservation** (`protect-targets.property.test.ts`): compares `blockReason` with `legacyBlockReason` (old code copied into the test) for generated events whose path is outside `fixtures/`; and checks that tools outside the matcher and unparseable events pass.

### Unit Tests

- `filePathOf`: each precedence rule, each legacy key, placeholder in `file_path`, placeholder with surrounding text, empty string, non-string values.
- `lint-on-save` end to end with the real event: placeholder argument, no argument, real argument, conflicting argument (stdin wins).
- `protect-targets`: one example per folder (seven), a new folder name, uppercase `FIXTURES/IODA/x`, a relative path, a path with `..` that leaves `fixtures/`, `fixtures/README.md` (allowed), deleting the directory `fixtures/ioda` (blocked), `reference/`, `.kiro/steering/`, `docs/SOURCES.md`, `LICENSE` (blocked), `fs_append` and `delete_file` (blocked), the matcher in the JSON equals `WRITE_TOOLS`.
- `green-before-done` hook file: `timeout` is a number, at least 180, at least three times the slowest of `green-before-done.timing.json`, and equal to `timeoutSeconds`. `docs/KIRO.md` contains the three measurements and the value from the same file.
- `events.test.mjs`: shape of every event file.

### Property-Based Tests

- `lint-on-save.property.test.ts`: Property 1 (fix) and Property 2 (preservation) as above.
- `protect-targets.property.test.ts`: Property 3 with `fc.stringMatching(/^[a-z0-9][a-z0-9._-]{0,15}$/)` for the folder name, `fc.constantFrom(...WRITE_TOOLS names)` for the tool, absolute or relative path, random case, nested depth 1 to 4; Property 4 against `legacyBlockReason`.
- Timeout (Property 5) is a single example test; there is nothing to generate.

### Integration Tests

- Run `node scripts/hooks/lint-on-save.mjs "{{filePath}}" < scripts/hooks/events/post-file-save.json` style invocations through `runHook`, with the real event and a temporary repository, as the client would.
- Run `protect-targets.mjs` on each real-shape event file and check exit code and the single STDERR line.
- Run `npm test` once at the end: all hook tests, the property tests and the events test pass, then `npm run lint` and `npm run typecheck`. Then run `node scripts/hooks/measure-green.mjs` and register the timeout. The measurement comes last because it measures the finished suite.
- After the next session start, compare `.cache/hooks/events/*.last.json` with `events/` once more. A difference is a new finding.
