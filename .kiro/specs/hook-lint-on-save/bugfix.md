# Bugfix Requirements Document

## Introduction

The `lint-on-save` hook is meant to run ESLint on every saved `.ts` or `.tsx` file and report problems. Since it was switched on it has printed nothing, even for files with lint problems. The recorded event in `.cache/hooks/events/lint-on-save.last.json` shows why: the client passes the command argument `{{filePath}}` without replacing it, while the real path arrives on stdin in the field `file_path`. The script trusts the first argument when one exists, so it takes the literal placeholder as the path, finds that it is not a TypeScript file, and returns silently.

The hook tests and the recorded events in `scripts/hooks/events/` use guessed event shapes (for example `tool_input.filePath`, a lower-case `preToolUse` name, and `file_text`), so they never exposed this. The spec also covers two defects found while checking the other four hooks against the real events: `protect-targets` guards only one of the seven folders under `fixtures/`, and `green-before-done` has no `timeout`.

Observed real events (same session):

- `PostFileSave`: `{session_id, hook_event_name, cwd, file_path}` with an absolute `file_path`.
- `PreToolUse`: `{session_id, hook_event_name, cwd, tool_name: "fs_write", tool_input: {path, text}}` with an absolute `path`.
- `Stop`: `{session_id, hook_event_name, cwd}`.
- `SessionStart`: `{hook_event_name}`.

Scope: `scripts/hooks/`, `.kiro/hooks/` and `docs/KIRO.md` only. No new hooks and no changes to agents.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN `lint-on-save` receives a `PostFileSave` event whose command argument is the unreplaced text `{{filePath}}` and whose stdin carries the real path in `file_path` THEN the system takes the placeholder as the file path, rejects it as not a `.ts` or `.tsx` file, and exits 0 without running ESLint.

1.2 WHEN a saved `.ts` or `.tsx` file contains lint problems and the hook runs as described in 1.1 THEN the system prints nothing and reports no problem to the agent.

1.3 WHEN the hook script resolves the file path THEN the system prefers the command argument over the event on stdin, so a literal placeholder hides the valid path in the event.

1.4 WHEN the `PostFileSave` event carries the path in `file_path` at the top level THEN the system reads the path only from the command argument or from `tool_input` in the fallback, and the hook test events (`scripts/hooks/events/`, for example `post-file-save.json` with `tool_input.filePath`, and `pre-write-*.json` with `file_text`) use shapes the client never sends, so no test fails.

1.5 WHEN `protect-targets` receives a write to a recorded fixture under `fixtures/energy-charts/`, `fixtures/ioda/`, `fixtures/ree/`, `fixtures/ripestat/`, `fixtures/sensor-community/` or `fixtures/wspr/` THEN the system allows the write, because only `fixtures/ripe-atlas/` is guarded, although every folder under `fixtures/` (seven on disk, six besides `ripe-atlas`) holds acceptance data.

1.6 WHEN `green-before-done` runs the full check (the command it runs before the agent is done: lint, typecheck and test) and the run takes longer than the client default of 60 seconds THEN the system is stopped by the client timeout, because `.kiro/hooks/green-before-done.json` sets no `timeout`.

### Expected Behavior (Correct)

2.1 WHEN `lint-on-save` receives a `PostFileSave` event whose command argument is the unreplaced text `{{filePath}}` and whose stdin carries the real path in `file_path` THEN the system SHALL read the path from `file_path` and run ESLint on that file.

2.2 WHEN a saved `.ts` or `.tsx` file contains lint problems THEN the system SHALL print the ESLint findings on STDERR with the repository-relative path and exit 1.

2.3 WHEN the hook script resolves the file path THEN the system SHALL take the path from the event on stdin first and use the command argument only as a fallback, and SHALL ignore an argument that is an unreplaced `{{...}}` placeholder.

2.4 WHEN the hook tests run THEN the system SHALL use event files that match the observed real shapes of `PostFileSave`, `PreToolUse`, `Stop` and `SessionStart`, including a regression test that feeds `lint-on-save` the real `PostFileSave` event with the argument `{{filePath}}` and expects the file to be linted.

2.5 WHEN `protect-targets` receives a write to a file under any recorded-fixture folder under `fixtures/` (`energy-charts`, `ioda`, `ree`, `ripe-atlas`, `ripestat`, `sensor-community`, `wspr`, and any folder added later) THEN the system SHALL block the write with exit 2 and one line on STDERR. The rule is "every folder under `fixtures/`". The hook guards agent writes only. The fetcher is a script started with `npm run`, not an agent write tool, so this hook never sees it, and the code SHALL contain no exception for it.

2.6 WHEN `green-before-done` is registered THEN the system SHALL set a `timeout`, in seconds, computed as three times the slowest of three measured runs of the full check (the command `green-before-done` runs), and no less than 180 seconds. The three measurements and the resulting value SHALL be recorded in `docs/KIRO.md`.

2.7 WHEN the other hooks (`protect-targets`, `publishable`, `green-before-done`, `session-brief`) are checked against the real events THEN the system SHALL report each finding with its evidence, and SHALL change a hook only where the evidence proves it wrong.

2.8 WHEN the hooks section of `docs/KIRO.md` is read THEN the system SHALL state what was wrong, how it was found, and the observed real event shapes.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN `lint-on-save` receives a path that is not a `.ts` or `.tsx` file THEN the system SHALL CONTINUE TO exit 0 without running ESLint.

3.2 WHEN `lint-on-save` receives a path to a file that does not exist THEN the system SHALL CONTINUE TO exit 0 without running ESLint.

3.3 WHEN `lint-on-save` lints a clean `.ts` or `.tsx` file THEN the system SHALL CONTINUE TO exit 0 with no output, and SHALL CONTINUE TO skip files that ESLint ignores without a warning.

3.4 WHEN a relative path is given to `lint-on-save` THEN the system SHALL CONTINUE TO resolve it against the repository root.

3.5 WHEN a hook receives an event it cannot parse THEN the system SHALL CONTINUE TO pass without blocking.

3.6 WHEN `protect-targets` receives a write under `reference/` or `.kiro/steering/`, or to `docs/SOURCES.md` or `LICENSE` THEN the system SHALL CONTINUE TO block it with exit 2.

3.7 WHEN `protect-targets` receives a write to an unprotected path, a non-write tool, or a path outside the repository THEN the system SHALL CONTINUE TO allow it.

3.8 WHEN every hook runs THEN the system SHALL CONTINUE TO write the last raw event it received to `.cache/hooks/events/<hook>.last.json`.

3.9 WHEN `publishable`, `session-brief` and `green-before-done` run with valid events THEN the system SHALL CONTINUE TO behave as documented in `docs/KIRO.md`, including the loop guard of `green-before-done`.

## Bug Condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type HookInvocation { argv, stdinEvent }
  OUTPUT: boolean

  RETURN X.stdinEvent.hook_event_name = "PostFileSave"
     AND X.stdinEvent.file_path ends with ".ts" or ".tsx"
     AND X.argv[0] is an unreplaced placeholder (matches "{{...}}")
END FUNCTION
```

```pascal
// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result ← lintOnSave'(X)
  ASSERT eslintWasRunOn(X.stdinEvent.file_path)
     AND (hasLintProblems(X.stdinEvent.file_path) IMPLIES result.exitCode = 1 AND result.stderr names the file)
END FOR

// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT lintOnSave(X) = lintOnSave'(X)
END FOR
```

The fix-checking and preservation properties above SHALL be implemented as real tests (fast-check property tests in `*.property.test.ts` files, run by `npm test`), not left as pseudocode. The `protect-targets` and `green-before-done` defects are checked by example tests: writes to each folder under `fixtures/` block, and the hook file carries a `timeout` of at least 180 seconds and at least three times the slowest measured run.
