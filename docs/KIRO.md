# How Kiro was used

Kiro wrote the application code of Flatline, one spec at a time, in Kiro CLI sessions without a screen, confined to this repository by `.kiro/settings/sandbox.json`. The people directing the project wrote the steering, the briefs and the reviews. Claude (Anthropic) was used outside the code: to plan and review the specs, diagnose defects on copies before each fix, draft documentation and make the video. The section "Work done outside Kiro" at the end lists what Kiro did not write, with one exception to the first sentence: the last change to the web application.

Every figure in this file was counted from the repository at commit `56d5f3b` with `git` and `grep`, or read from the logs of the Kiro sessions.

## At a glance

| What                                        | Count                                   | Where                                                  |
| ------------------------------------------- | --------------------------------------- | ------------------------------------------------------ |
| Specs                                       | 17: 10 feature specs and 7 bugfix specs | `.kiro/specs/`                                         |
| Requirements in feature specs               | 172                                     | `Requirement` headings in `requirements.md`            |
| Acceptance lines with SHALL                 | 1,623                                   | `requirements.md` and `bugfix.md`                      |
| Task boxes marked done                      | 592 of 629                              | `tasks.md`                                             |
| Correctness properties in designs           | 158                                     | `design.md`                                            |
| Property-test files / fast-check assertions | 82 / 212                                | `*.property.test.ts(x)`                                |
| Test files                                  | 286                                     | `*.test.*`                                             |
| Tests run by `npm test`                     | 1,979, all passing                      | the web app's own suite, with its components, runs 522 |
| Hooks                                       | 5                                       | `.kiro/hooks/`                                         |
| Steering files                              | 7 (5 always, 2 auto)                    | `.kiro/steering/`                                      |
| Custom agents                               | 2                                       | `.kiro/agents/`                                        |
| MCP server for the build                    | 1, with 6 tools                         | `mcp/outage-lab/`                                      |
| MCP endpoint of the product                 | 1, read-only                            | `/mcp` on the Worker, `docs/API.md`                    |
| Power                                       | 1                                       | `power/add-a-witness/`                                 |

## How a spec was run

Each feature spec started from a brief: one decision per line, the properties the code must satisfy, the files Kiro may write, the commands it must not run, and one rule: stop before any code if something in the brief cannot be made true, and say why. Kiro wrote the requirements; they were reviewed; Kiro wrote the design, with a hand-worked example for each calculation; it was reviewed; Kiro wrote the tasks and ran them. `control-panel` went the other way round, design first, because it started from how the pages must look.

Each bugfix spec started from a defect that had been reproduced first: what happens, what should happen with exact values, the cause, the tests that must fail before and pass after, and what must not be touched.

Lint, typecheck and the tests ran before every session ended (hook `green-before-done`).

## The specs

In the order they were built. Some spec texts cite another spec by the number of its brief, which is not the order here.

### 1. `workspace` (quick spec)

- **Asked:** a TypeScript npm-workspaces monorepo with shared lint, typecheck and tests, and no feature code.
- **Produced:** 8 sections of numbered requirements (this quick spec does not use SHALL), a design with 4 correctness properties, 6 tasks with 40 boxes, all done.
- **Requirement 8.1:** "On a clean clone, the command sequence `npm install && npm run lint && npm run typecheck && npm test` completes with exit code 0 and no errors."
- **Covered by:** the `green-before-done` hook, which runs the same checks at the end of every session, and `scripts/vitest-aliases.test.ts`, added later so that the tests pass before any build.

### 2. `witness-adapters` (requirements first)

- **Asked:** pure parsers for RIPE Atlas, IODA and RIPEstat, a witness registry, a fixture fetcher, and contract tests on recorded data.
- **Produced:** 11 requirements, 109 SHALL lines, 9 correctness properties, 13 tasks with 47 boxes, all done.
- **Requirement 3.9:** "THE Skip_Report SHALL satisfy `read = kept + skipped` for every Adapter_Result."
- **Covered by:** `packages/adapters/src/skip-accounting.property.test.ts` (Property 5, "Skip accounting is exact"), on every parser.

### 3. `field-witnesses` (requirements first)

- **Asked:** adapters for citizen air sensors, amateur radio receivers, grid generation and grid demand, checked against the Iberian reference values.
- **Produced:** 14 requirements, 160 SHALL lines, 7 correctness properties, 10 tasks with 41 boxes, all done.
- **Requirement 7.6:** "THE WSPR_Live_Parser SHALL set the `deviceId` of each device and each report to the Device_Id_Of_Receiver, so that the same Call_Sign, after trimming and conversion to upper case, gives the same `deviceId` in every payload."
- **Covered by:** `packages/adapters/src/wspr/identity.property.test.ts` (Properties 5 and 6).

### 4. `hook-lint-on-save` (bugfix spec)

- **Asked:** fix the hook that never linted a file (see "What went wrong").
- **Produced:** a bug analysis with the bug condition, 18 SHALL lines, a design with 5 properties, 6 tasks with 14 boxes, all done.
- **Clause 2.1:** "WHEN `lint-on-save` receives a `PostFileSave` event whose command argument is the unreplaced text `{{filePath}}` and whose stdin carries the real path in `file_path` THEN the system SHALL read the path from `file_path` and run ESLint on that file."
- **Covered by:** `scripts/hooks/lint-on-save.regression.test.mjs`, which feeds the real recorded event.

### 5. `detection-engine` (requirements first)

- **Asked:** the engine (nine recursive pieces, each with one job), the reference statistics, `npm run validate` and the scoreboard.
- **Produced:** 47 requirements, 476 SHALL lines, 34 correctness properties, 28 tasks, all done.
- **Requirement 17.10:** "WHEN every Bin of a Detecting_Family carries the same Evidence `e` above zero and the CUSUM starts at zero, THE Engine SHALL grow that CUSUM by exactly `e` per Bin until it reaches the cap."
- **Covered by:** `packages/engine/src/onset/cusum.property.test.ts` (Property 20).

### 6. `outage-lab` (quick spec)

- **Asked:** an MCP server over the recorded data, and a power for adding a witness.
- **Produced:** 13 requirements, 97 SHALL lines, 3 correctness properties, 14 tasks with 49 boxes, all done.
- **Requirement 7.1:** "WHEN `compare` is called with an Event and a statistic name, THE Outage_Lab SHALL obtain the engine value from the Engine_Statistics, obtain the Target value, and return both values, the absolute difference, the Tolerance and a `pass` flag."
- **Covered by:** `mcp/outage-lab/src/compare.property.test.ts` (Property 3: the pass flag agrees exactly with the tolerance rule).

### 7. `observatory-map` (requirements first)

- **Asked:** the web app: map, replay theatre, scoreboard and sources pages, and the shared `catalog-types` package with the bundle validator.
- **Produced:** 24 requirements, 244 SHALL lines, 11 correctness properties, 29 tasks. 28 are done; task 29, the final verification with its manual checklist, is left in progress.
- **Requirement 24.6:** "THE test suite SHALL include a fast-check property of the word rule of Requirement 14, criterion 10, over generated Zones, Levels and Kind_Labels, on the rendered pages `/`, `/replay`, `/replay/<event>`, `/scoreboard` and `/sources`, that tells a Kind_Label and a quote from own copy by the Verbatim_Marker."
- **Covered by:** `apps/web/src/static-checks/word-rule.property.test.tsx` (Property 8).

### 8. `field-kit` (requirements first)

- **Asked:** the answer for a zone as one line of plain text, a radio gateway that answers with it, and a node program for a small battery-powered computer.
- **Produced:** 24 requirements, 170 SHALL lines, 18 correctness properties, 19 tasks with 102 boxes. 17 tasks and 66 boxes are done. Open: tasks 19 and 20 (the browser sentinel) and the optional property-test sub-tasks whose tests were not written.
- **Property 2 (design):** "Every encoded line fits its limit in UTF-8 bytes"
- **Covered by:** `packages/compact/src/line-bytes.property.test.ts`. The radio and the node are designs: nothing was sent through a radio and no node has been built (`docs/RADIO.md`, `docs/NODE.md`).

### 9. `scoreboard-contract` (bugfix spec)

- **Asked:** make the scoreboard page read the file the engine writes.
- **Produced:** a bug analysis, 13 SHALL lines, a design with 4 properties, 6 tasks, all done.
- **Clause 2.1:** "WHEN the reader is given the committed `validation/scoreboard.json` THEN the system SHALL accept it"
- **Covered by:** `packages/catalog-types/src/scoreboard.test.ts` and `apps/web/src/pages/ScoreboardPage.committed.test.tsx`, both on the committed file.

### 10. `replay-catalog` (requirements first)

- **Asked:** one command, `npm run build:catalog`, that turns each recorded event into a replay bundle through the engine, writes the catalogue index, and adds one labelled simulation.
- **Produced:** 13 requirements, 70 SHALL lines, 8 correctness properties, 12 tasks with 44 boxes, all done.
- **Requirement 7.4:** "WHEN called twice with equal arguments, THE Bundle_Function SHALL return equal bundles."
- **Covered by:** `scripts/build-catalog/bundle.property.test.ts` (Property 3, "Same inputs, same bytes"), which builds each generated input twice and compares the serialised results.

### 11. `live-reading` (requirements first)

- **Asked:** a snapshot script that fetches the last hours from public sources, runs the engine and writes plain files; a Worker that serves them and answers software agents; a scheduled workflow that refreshes them.
- **Produced:** 11 requirements, 60 SHALL lines, 17 correctness properties, 11 tasks with 50 boxes, all done.
- **Requirement 1.5:** "IF the Watch_List holds more than 30 zones, THEN THE Snapshot SHALL stop with an error that names the limit."
- **Covered by:** `scripts/live/watch-list.property.test.ts` (Property 2), on lists of up to 60 zone codes: above 30 the result is an error that names 30.

### 12. `control-panel` (design first)

- **Asked:** a control panel for blackouts in the web app: a new frame, eight pages and a night-Earth look. Presentation and navigation only.
- **Produced:** 15 requirements derived from the design, 95 SHALL lines, 14 correctness properties, 14 tasks with 47 boxes, all done.
- **Requirement 11.7:** "THE Radio_Desk SHALL give for any valid query the same bytes as the gateway."
- **Covered by:** `apps/web/src/pages/radio/desk.property.test.ts` (Property 7, "Radio desk bytes"), which compares the desk's lines with the gateway's own function for generated queries.

### 13. `live-reading-fixes` (bugfix spec)

- **Asked:** fix what the first real run of `npm run live:snapshot` showed: a false alarm in the leak check, source replies read wrong, a wrong grid reference, and three faults in the Worker.
- **Produced:** a bug analysis, 18 SHALL lines, a design with 9 properties, 5 tasks with 7 boxes, all done.
- **Clause 2.5:** "WHEN a source answered but its payload gave the engine nothing THEN the system SHALL give the note "It answered, but its reply could not be read.""
- **Covered by:** `scripts/live/live-replies.test.ts`, which runs a whole snapshot with an unreadable reply from the grid operator and checks the note.

### 14. `engine-recovery-realert` (bugfix spec)

- **Asked:** stop the engine raising alerts that no witness supports: a confirmed episode that reopens after an outage recovers, and a level witness judged against a same-day baseline of a few points.
- **Produced:** a bug analysis with the bug condition, 14 SHALL lines, a design with 5 properties, 6 tasks, all done.
- **Clause 2.4:** "WHEN a result has level watch or confirmed THEN the system SHALL have an open episode in that result."
- **Covered by:** `packages/engine/src/levels/recovery.property.test.ts`, which plays random calm and dark phases through the engine.

### 15. `control-panel-fixes` (bugfix spec)

- **Asked:** fix six groups of defects reproduced in a headless browser with a real live reading of 27 zones, without changing tokens, type scale or page structure.
- **Produced:** a bug analysis, 38 SHALL lines, a design with 6 properties, 6 tasks with 34 boxes, all done.
- **Clause 2.19:** "WHEN `navigate` changes the path THEN it SHALL set scroll to top; WHEN only the query changes THEN it SHALL keep scroll."
- **Covered by:** `apps/web/src/router/Router.scroll.test.tsx`: no scroll call for a query change, one call to the top for a path change.

### 16. `live-reading-gaps` (bugfix spec)

- **Asked:** record the decision that the live reading keeps the same-day baseline (the hour-of-week rule was measured and made the night worse), and fix two defects that each made the live reading write nothing for any zone.
- **Produced:** a bug analysis with the bug condition, 16 SHALL lines, a design with 2 properties, 3 tasks with 14 boxes, all done.
- **Clause 2.3 (first sentence):** "WHEN a zone is not `no_reading` and `r.fusedDarkShare.sourceId` is empty THEN the system SHALL write `darkShare` and `darkShareInterval` as `null` (there is no dark share to publish, and `0` would be an invented figure)."
- **Covered by:** `scripts/live/to-state-figures.test.ts`, which runs a snapshot with one source down and expects a quiet zone with no dark share.

### 17. `housekeeping-fixes` (bugfix spec)

- **Asked:** fix nine independent defects found by using each piece as a third party would, each with one task and its own test.
- **Produced:** a bug analysis with the bug condition, 25 SHALL lines, a design with 2 properties, 10 tasks with 46 boxes, all done.
- **Clause 2.11:** "WHEN `docs/NODE.md` is read THEN the system SHALL say "The Worker has no sentinel intake yet.", changed in its generator `apps/node/src/node-doc-prose2.ts` and regenerated with `node apps/node/src/build-node-doc.ts > docs/NODE.md`."
- **Covered by:** `apps/node/src/docs-sync.test.ts`, which expects that sentence and expects the file to equal the generator's output.

## Hooks

Five hooks run in every session. Each is one file in `.kiro/hooks/` (format `version: "v1"`, with `trigger`, `matcher` and a `command` action) that calls a Node script in `scripts/hooks/`. The scripts have no dependencies and make no network calls. Each has a test in `scripts/hooks/` that feeds it a recorded event (`scripts/hooks/events/`) or a throw-away git repository, and `npm test` runs them.

| Hook                | Trigger                          | What it automates                                                                                                                                                                                                                                                                                  | Why                                                                                                                                                       |
| ------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `protect-targets`   | `PreToolUse`, write tools        | Blocks (exit 2, one line on STDERR) any agent write under `reference/`, `.kiro/steering/` or any folder under `fixtures/`, and to `docs/SOURCES.md` and `LICENSE`. Write tools: `fs_write`, `fs_append`, `str_replace`, `delete_file` and older names.                                             | These files are the acceptance targets and the rules. An agent that cannot get a test to pass must not change the target.                                 |
| `lint-on-save`      | `PostFileSave`, `.ts` and `.tsx` | Runs ESLint on the saved file (the `file_path` field of the event on stdin) and prints what it finds. `eslint.config.ts` carries the purity rules of `packages/engine`: no `Date.now`, no `new Date()` without arguments, no `Math.random`, no `fetch`, no `process`, no `node:` imports.          | The engine must run unchanged in Node, in a Worker and in a browser. A violation is caught at the save, not in review.                                    |
| `publishable`       | `Stop`                           | Scans every file git would commit (tracked and untracked, ignore rules applied, gzip unpacked) for IODA and RIPEstat payloads, absolute home paths, e-mail addresses other than `noreply@…invalid`, and key or token shapes. On a finding it exits 1 with the paths and the rule, never the value. | `data-truth.md` forbids committing IODA and RIPEstat payloads, and `privacy.md` forbids personal data. The session continues and fixes it before it ends. |
| `green-before-done` | `Stop`                           | Runs `npm run lint`, `npm run typecheck` and `npm test`, with a measured `timeout`. On a failure it exits 1 with the command and the last 40 lines.                                                                                                                                                | A session should not end on a red workspace.                                                                                                              |
| `session-brief`     | `SessionStart`                   | Prints at most 15 lines: the last commit, each spec with tasks done over total, and the headline of `validation/scoreboard.json` when it exists.                                                                                                                                                   | A new session starts oriented without reading the repository. Every figure is read from git or a file, none is typed.                                     |

### Details that are easy to get wrong

- **Markers for non-redistributable payloads.** `publishable` looks for a field that `docs/SOURCES.md` documents for each payload, written as a JSON key. IODA: `"datasource"` with a value of `ping-slash24`, `bgp`, `merit-nt`, `gtr` or `gtr-norm`. RIPEstat: `"v4_prefixes_ris"`. It also flags any file in `fixtures/ioda/` or `fixtures/ripestat/` other than `README.md`. Files that git ignores are not scanned, because git will not commit them. If a source's documented payload shape changes, the marker in `scripts/hooks/publishable.mjs` must change with it.
- **Loop guard.** `green-before-done` skips the run when the content of the files under `packages/`, `apps/` and `scripts/` (not `dist/` or `node_modules/`) is the same as at its last green run. The third failed stop in a row exits 0 and says on STDERR that the workspace is not green; the counter then resets. State is in `.cache/hooks/green-before-done.json`.
- **Event log.** Every hook writes the last raw event it received to `.cache/hooks/events/<hook>.last.json`. That folder is git-ignored. Read it to see the real event shape of the client in use.
- **Speed.** All hooks finish well under two seconds on this repository, except `green-before-done`, which runs the full checks.

### What was wrong, and how it was found

The hooks were written from the documented hook contract before any of them had run in a session. Each hook logs the last raw event it receives to `.cache/hooks/events/<hook>.last.json`, and reading those logs after a real session showed the defects.

- **`lint-on-save` never linted anything.** The command passed `"{{filePath}}"` as an argument, and the script trusted its first argument over the event. The log showed `argv: ["{{filePath}}"]`: the client does not replace the placeholder. The real path was in the `file_path` field of the event on stdin all along. The literal `{{filePath}}` does not end in `.ts`, so the script exited 0 without output on every save. The script now reads `file_path` first, ignores any argument that still holds a `{{...}}` placeholder, and the hook command no longer passes one.
- **Why the tests did not see it.** The recorded events in `scripts/hooks/events/` were guessed (`tool_input.filePath`, `file_text`, a lower-case `preToolUse`), and the lint test always gave the path as a real argument. No test fed the script the placeholder. The event files now have the observed shapes, `scripts/hooks/events.test.mjs` fixes their key sets, and `scripts/hooks/lint-on-save.regression.test.mjs` feeds the real event with the unreplaced placeholder.
- **`protect-targets` guarded one fixture folder of seven.** It listed `fixtures/ripe-atlas/` only. It now blocks any path under `fixtures/<folder>/`, also for folders added later, and the deletion of a whole folder. `fixtures/README.md` stays writable. The fixture fetcher runs as `npm run fixtures:fetch`, a shell command this hook never sees, so the hook needs no exception for it. The matcher also gained `fs_append` and `delete_file`, the names of the write tools of the agent in use; the older names stay.
- **`green-before-done` had no timeout.** The client default is 60 seconds. It now has a measured one (below).

### Observed event shapes

Recorded in `.cache/hooks/events/*.last.json` during real sessions. `<root>` is the absolute repository root; the files in `scripts/hooks/events/` write it as `$ROOT`.

| Event          | JSON on stdin                                                                                                                    |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `PostFileSave` | `{ session_id, hook_event_name: "PostFileSave", cwd: "<root>", file_path: "<root>/<file>" }`, argument `{{filePath}}` unreplaced |
| `PreToolUse`   | `{ session_id, hook_event_name: "PreToolUse", cwd: "<root>", tool_name, tool_input }`                                            |
| `Stop`         | `{ session_id, hook_event_name: "Stop", cwd: "<root>" }`                                                                         |
| `SessionStart` | `{ hook_event_name: "SessionStart" }`, with no `cwd` and no `session_id`                                                         |

Observed `tool_input` shapes: `fs_write` has `{ path, text }` and `str_replace` has `{ path, oldStr, newStr, replace_all }`, with an absolute `path`. The `tool_input` of read and shell tools was not observed; `pre-read-reference.json` and `pre-shell.json` say so in a `_note` field, and their tests only check that a non-write tool passes.

### The other hooks against the real events

| Hook                | Finding                                                                                                                                                      | Change                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| `protect-targets`   | The real `PreToolUse` event matches what the script reads: `tool_name`, `cwd` and an absolute `tool_input.path`. `str_replace` was observed and was matched. | Every `fixtures/` folder; two tool names. |
| `publishable`       | Reads nothing from the `Stop` event; it scans the files git would commit.                                                                                    | None.                                     |
| `green-before-done` | Reads nothing from the `Stop` event; the loop guard uses its own state file.                                                                                 | Timeout only.                             |
| `session-brief`     | `SessionStart` carries no `cwd`; the script finds the root from its own location, so that does not matter.                                                   | None.                                     |

### Timeout of green-before-done

`node scripts/hooks/measure-green.mjs` times the full check (`npm run lint`, `npm run typecheck`, `npm test`) three times in a row, writes `scripts/hooks/green-before-done.timing.json` and sets `timeout` in `.kiro/hooks/green-before-done.json` to `max(180, ceil(3 × slowest run))` seconds. A test fails if the hook file, the timing file and this table disagree.

| Full check | Time   |
| ---------- | ------ |
| Run 1      | 9.8 s  |
| Run 2      | 19.9 s |
| Run 3      | 12.1 s |
| Slowest    | 19.9 s |
| Timeout    | 180 s  |

Run the script again when the test suite grows, and commit the three files together.

### Known limits

- `protect-targets` sees only tools named in its matcher and only the path fields `path`, `file_path`, `filePath`, `file`, `target`, `targetFile`, `destination`, `paths` and `files`. It guards agent write tools only. It does not read shell commands, so `cat > reference/x` through a shell tool is not stopped, and the fixture fetcher, started with `npm run`, is not seen at all. An event it cannot parse passes.
- Files in fixture folders, such as `fixtures/ioda/README.md`, are blocked for the agent too. A person edits them.
- `fs_append` and `delete_file` come from the tool list of the agent in use; no event with these names has been recorded yet.
- The Kiro IDE may not pass the event JSON to command hooks on tool events. In that case `protect-targets` has nothing to check and passes everything.

## Steering

Seven files in `.kiro/steering/`. `product.md`, `data-truth.md`, `privacy.md`, `structure.md` and `tech.md` load in every session. `design.md` and `science.md` load when the work matches their description (`inclusion: auto`). `science.md` links `reference/METHOD.md` with `#[[file:…]]`, so Kiro reads the live reference method. The `protect-targets` hook blocks agent writes to this folder. Seventeen commits touch the steering; most follow a review that traced an error back to a rule.

## Custom agents

Kiro wrote two agents in the session without a spec. `truth-reviewer` is read-only: it checks a change against `data-truth.md`, `privacy.md`, `design.md` and `docs/SOURCES.md`, may run only `git diff`, `git status`, `git log`, `npm test` and lint, and reports findings as file and line, rule and one sentence. `witness-builder` guides the addition of one witness.

The session logs show that neither agent was invoked in a build session. They are in the repository, ready to use. The sub-agents that did the work were Kiro's own: the logs record more than 330 sub-agent runs, about 260 of them executing spec tasks.

## Power

`power/add-a-witness` walks an agent through adding one data source: terms, fixture, adapter, registry entry, contract test and validation. It connects to Outage Lab. It leaves the row in `docs/SOURCES.md` to a person, because the agent may not write that file. The power was not activated in a later session, and no third-party power was installed.

## How the MCP server was used

Outage Lab was built before the engine on purpose, so that a statistic is built against recorded data and reference values and not against memory. The log of the engine's task run records 90 calls to it, from 14 of the run's 32 task sub-agents: `window` 42, `target` 20, `compare` 13, `list_events` 7, `list_witnesses` 5 and `scoreboard` 3. Four calls failed on an invalid argument. `compare` answered "not built yet" twelve times, because the engine did not yet export the statistics it compares; it does now. No other session called the server.

<!-- mcp-docs:start -->
<!-- Generated by scripts/mcp-docs.ts. Inputs: mcp/outage-lab (in-memory), reference/, fixtures/, validation/scoreboard.json, .kiro/settings/mcp.json. Run `npm run mcp:docs` to refresh. Do not edit by hand. -->

## MCP

Outage Lab is an MCP server (`mcp/outage-lab`, started with `npm run mcp`). It gives the agent real data windows, the reference targets and the engine's own figures, so a witness or a statistic is built against recorded data and not against memory. Every answer below was produced by the tool using the fixtures permitted for redistribution. Long lists are cut to three items.

### `list_events`

Lists the replayable events and what is on disk.

Arguments:

```json
{}
```

Answer:

```json
{
  "events": [
    {
      "id": "iberia",
      "onset": "2025-04-28T10:33:00.000Z",
      "countries": ["ES", "PT"],
      "fixtures": [
        { "zone": "ES", "witnesses": ["ripe-atlas", "sensor-community", "wspr", "... 2 more"] },
        { "zone": "PT", "witnesses": ["ripe-atlas", "sensor-community", "wspr", "... 1 more"] }
      ]
    },
    {
      "id": "chile",
      "onset": "2025-02-25T18:16:00.000Z",
      "countries": ["CL"],
      "fixtures": [{ "zone": "CL", "witnesses": ["ripe-atlas"] }]
    },
    {
      "id": "ecuador",
      "onset": "2024-06-19T20:17:00.000Z",
      "countries": ["EC"],
      "fixtures": [{ "zone": "EC", "witnesses": ["ripe-atlas"] }]
    },
    "... 10 more"
  ]
}
```

### `list_witnesses`

Lists the witness registry.

Arguments:

```json
{}
```

Answer:

```json
{
  "witnesses": [
    {
      "id": "ripe-atlas",
      "kind": "device",
      "families": ["ripe-atlas-probes"],
      "maxAgeSeconds": 900,
      "storable": true,
      "creditLine": "Data: RIPE Atlas (RIPE NCC)"
    },
    {
      "id": "ioda",
      "kind": "level",
      "families": ["ioda-active-probing", "routing", "ioda-telescope", "... 1 more"],
      "maxAgeSeconds": 3600,
      "storable": false,
      "creditLine": "Data: IODA, Georgia Institute of Technology",
      "fixtures": "absent"
    },
    {
      "id": "ripestat",
      "kind": "level",
      "families": ["routing"],
      "maxAgeSeconds": 21600,
      "storable": false,
      "creditLine": "Data: RIPEstat (RIPE NCC)",
      "fixtures": "absent"
    },
    "... 6 more"
  ]
}
```

### `window`

Five-minute bins of one witness in one zone (three bins shown).

Arguments:

```json
{ "event": "iberia", "zone": "ES", "witness": "ripe-atlas", "weekOffset": 0, "binCount": 3 }
```

Answer:

```json
{
  "event": "iberia",
  "zone": "ES",
  "witness": "ripe-atlas",
  "weekOffset": 0,
  "kind": "device",
  "firstBin": 0,
  "binCount": 3,
  "bins": [
    {
      "startUtc": 1745818380,
      "startIso": "2025-04-28T05:33:00.000Z",
      "expected": 196,
      "reporting": 196,
      "silent": 0
    },
    {
      "startUtc": 1745818680,
      "startIso": "2025-04-28T05:38:00.000Z",
      "expected": 196,
      "reporting": 195,
      "silent": 1
    },
    {
      "startUtc": 1745818980,
      "startIso": "2025-04-28T05:43:00.000Z",
      "expected": 196,
      "reporting": 195,
      "silent": 1
    }
  ],
  "fact": {
    "unit": "devices",
    "sourceId": "ripe-atlas",
    "observedAt": "2025-04-28T05:33:00.000Z",
    "retrievedAt": "<time of the last validate run>",
    "certainty": "measured",
    "creditLine": "Data: RIPE Atlas (RIPE NCC)"
  }
}
```

### `target`

The independent reference values and the METHOD.md section behind them.

Arguments:

```json
{ "event": "iberia" }
```

Answer:

```json
{
  "status": "ok",
  "event": "iberia",
  "statistic": null,
  "values": [
    {
      "zone": "ES",
      "statistic": "probesConnected",
      "value": 196,
      "kind": "count",
      "tolerance": 0,
      "certainty": "reference",
      "source": "reference/expected.json",
      "methodSection": "Probe statistic (RIPE Atlas)"
    },
    {
      "zone": "ES",
      "statistic": "peakDisconnected20min",
      "value": 142,
      "kind": "count",
      "tolerance": 0,
      "certainty": "reference",
      "source": "reference/expected.json",
      "methodSection": "Probe statistic (RIPE Atlas)"
    },
    {
      "zone": "ES",
      "statistic": "peakShare",
      "value": 0.724,
      "kind": "number",
      "tolerance": 0.02,
      "certainty": "reference",
      "source": "reference/expected.json",
      "methodSection": "Probe statistic (RIPE Atlas)"
    },
    "... 140 more"
  ],
  "methodSections": [
    {
      "title": "Probe statistic (RIPE Atlas)",
      "body": "Inputs: `fixtures/ripe-atlas/<event>/connections.json.gz` and `probes.json.gz`.\n\n1. `country(probe)` is `country_code` in the probe archive. Probes without a co..."
    },
    {
      "title": "Observatory statistic (IODA)",
      "body": "Inputs: `fixtures/ioda/<event>/<CC>.json` for the event, and `<CC>.minus1w.json`, `minus2w`, `minus3w` for the same hours one, two and three weeks earlier.\n\n`da..."
    },
    {
      "title": "Routing statistic (RIPEstat)",
      "body": "Input: `fixtures/ripestat/<event>/<CC>.json`.\n\nPoints are `(timeline[0].starttime, value)` from `data.stats`, without nulls and `-1`. `pre` holds the points in ..."
    },
    "... 3 more"
  ]
}
```

### `compare`

The engine's value against the reference, within the tolerance.

Arguments:

```json
{ "event": "iberia", "statistic": "peakShare" }
```

Answer:

```json
{
  "status": "ok",
  "event": "iberia",
  "comparisons": [
    {
      "zone": "ES",
      "statistic": "ES.peakShare",
      "kind": "number",
      "certainty": "reference",
      "source": "reference/expected.json",
      "engineValue": 0.724,
      "targetValue": 0.724,
      "tolerance": 0.02,
      "absoluteDifference": 0,
      "pass": true
    },
    {
      "zone": "PT",
      "statistic": "PT.peakShare",
      "kind": "number",
      "certainty": "reference",
      "source": "reference/expected.json",
      "engineValue": 1,
      "targetValue": 1,
      "tolerance": 0.02,
      "absoluteDifference": 0,
      "pass": true
    }
  ]
}
```

### `scoreboard`

The validation scoreboard, in whatever state the repository has.

Arguments:

```json
{}
```

Answer:

```json
{
  "status": "ok",
  "headline": {
    "gateStatus": "pass",
    "settingsHash": "059ce654",
    "eventsTotal": {
      "value": 13,
      "unit": "events",
      "sourceId": ["energy-charts", "ioda", "ree", "... 4 more"],
      "observedAt": "2025-07-04T12:51:00.000Z",
      "retrievedAt": "<time of the last validate run>",
      "certainty": "measured"
    },
    "eventsDetectedAtWatch": {
      "value": 11,
      "unit": "events",
      "sourceId": ["energy-charts", "ioda", "ree", "... 4 more"],
      "observedAt": "2025-07-04T12:51:00.000Z",
      "retrievedAt": "<time of the last validate run>",
      "certainty": "inferred"
    },
    "eventsDetectedAtConfirmed": {
      "value": 10,
      "unit": "events",
      "sourceId": ["energy-charts", "ioda", "ree", "... 4 more"],
      "observedAt": "2025-07-04T12:51:00.000Z",
      "retrievedAt": "<time of the last validate run>",
      "certainty": "inferred"
    },
    "falseAlarmsWatch": {
      "rate": {
        "value": 3.9175506268081,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "upperLimit95": {
        "value": 4.815982004911939,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "alarms": {
        "value": 65,
        "unit": "count",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "measured"
      },
      "zoneHours": {
        "value": 16592,
        "unit": "zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "measured"
      },
      "isUpperBound": false,
      "boundedNotVerified": false
    },
    "falseAlarmsConfirmed": {
      "rate": {
        "value": 0.662970106075217,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "upperLimit95": {
        "value": 1.0973670594806928,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "alarms": {
        "value": 11,
        "unit": "count",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "measured"
      },
      "zoneHours": {
        "value": 16592,
        "unit": "zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "measured"
      },
      "isUpperBound": false,
      "boundedNotVerified": false
    },
    "falseAlarmsConfirmedTwoOrMoreBlocks": {
      "rate": {
        "value": 0.6632899179932464,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "upperLimit95": {
        "value": 1.0978964213038866,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "alarms": {
        "value": 11,
        "unit": "count",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "measured"
      },
      "zoneHours": {
        "value": 16584,
        "unit": "zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "measured"
      },
      "isUpperBound": false,
      "boundedNotVerified": false
    },
    "falseBlackoutAlarms": {
      "value": 0,
      "unit": "count",
      "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
      "observedAt": "2025-07-04T12:51:00.000Z",
      "retrievedAt": "<time of the last validate run>",
      "certainty": "measured"
    },
    "medianDelaySecondsToWatch": {
      "value": 120,
      "unit": "seconds",
      "sourceId": ["energy-charts", "ioda", "ree", "... 4 more"],
      "observedAt": "2025-07-04T12:51:00.000Z",
      "retrievedAt": "<time of the last validate run>",
      "certainty": "inferred"
    },
    "medianDelaySecondsToConfirmed": {
      "value": 90,
      "unit": "seconds",
      "sourceId": ["energy-charts", "ioda", "ree", "... 4 more"],
      "observedAt": "2025-07-04T12:51:00.000Z",
      "retrievedAt": "<time of the last validate run>",
      "certainty": "inferred"
    },
    "controlZoneHours": {
      "value": 16592,
      "unit": "zone-hours",
      "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
      "observedAt": "2025-07-04T12:51:00.000Z",
      "retrievedAt": "<time of the last validate run>",
      "certainty": "measured"
    },
    "...": "4 more keys"
  }
}
```

### Client configuration

Contents of `.kiro/settings/mcp.json`:

```json
{
  "mcpServers": {
    "outage-lab": {
      "command": "npm",
      "args": ["run", "mcp"],
      "disabled": false
    }
  }
}
```

<!-- mcp-docs:end -->

## Property-based tests: what they caught

Two failures in the logs of the engine's task run, both fixed in the code and not in the test:

- The property "the earlier-week figures are the same for any order of the zones" (`packages/engine/src/reference-statistics/reference-statistics.property.test.ts`) failed with zones of one event whose windows started at different times. The code took the start of the last zone. Kiro changed it to the earliest start, in `packages/engine/src/reference-statistics/earlier-weeks.ts`.
- The property "every numeric fact has a unit, a non-empty source and a certainty" (`scripts/validate/scoreboard.property.test.ts`) failed on a run with no events: the headline carried a figure with an empty list of sources. Kiro gave that case an explicit source text, in `scripts/validate/scoreboard-headline.ts`.

One case went the weaker way. The property "the quantile inverts the distribution function" failed three times. Kiro fixed the code (`packages/engine/src/stats/beta.ts`) and also narrowed the domain of the property.

## What went wrong and what we changed

- **Hooks built without a spec, against guessed events.** `lint-on-save` passed `{{filePath}}` as an argument, the client did not replace it, and the hook exited without output on every save. Its tests passed because their events were guessed. The hooks' own event logs showed it. The `hook-lint-on-save` bugfix spec fixed it, replaced the guessed events with observed ones, added a regression test, and found that `protect-targets` guarded one fixture folder of seven.
- **Two specs, two file formats.** The web app (`observatory-map`) read the scoreboard as a flat headline plus `detection` and `controls`. The engine (`detection-engine`) writes grouped false-alarm figures and puts rows under `detector`. The page said "Scoreboard not built". The `scoreboard-contract` bugfix spec fixed the reader and the page and left the engine's file unchanged.
- **Kiro stopped before code to fix the contract.** In `replay-catalog`, Kiro reported two gaps: a replay file could not say which witnesses were missing, and the validator could not reject a "measured" figure inside a simulation without breaking web tests. It proposed a change to the shared types, the validator and one line of the replay page. The change was approved and it went on. The same spec accepted a limit: the recordings stop three hours after each onset, so only the simulation shows a recovery.
- **The engine design was corrected on paper.** Review of the design, using Kiro's own hand-worked examples, found eleven corrections before any code. Three came from `science.md`, written by the direction and followed faithfully by Kiro: evidence counted in both directions, a three-state model, and a fusion that counted the same data twice. Four were Kiro's choices: a hand-written transition matrix that left a 15 % chance of an outage with no evidence, a drift term that broke the threshold formula, a hidden floor on the normal rate, and a memory that took four hours to notice an outage. The rule was fixed in steering, not only in the spec.
- **Kiro's own requirements analysis.** On the engine's requirements (34 at the time), Kiro found eight points, among them a 90 % interval that can leave out its own estimate near zero, a 10 ms budget with no margin, and a property that `science.md` asked of every filter and that made no sense for three of them. It also added three requirements the steering demanded and the brief had missed.
- **Found in recorded data.** Contract tests on real fixtures showed that two IODA control files lack one signal, that one country has no probe at all, and that two probes have no coordinates. Kiro asked before choosing a rule each time. Probes without coordinates are kept with null coordinates.
- **The first real night.** The first run of the live reading on real data, on a night with no outage, called one zone a confirmed power outage and put another on watch. `live-reading-fixes` corrected how the replies of the sources were read. `engine-recovery-realert` fixed the cause in the engine: an episode that reopened after a recovery, and a same-day baseline built from too few values. On the same recorded night the reading then gave 27 quiet zones, and on the scoreboard the confirmed false alarms fell from 25 to 11 with the same 10 of 13 events confirmed. The median delay to watch rose from 60 to 120 seconds.
- **An alternative that was measured and not shipped.** Comparing each hour with the same hour of earlier weeks looked like the obvious fix for the night. Measured on the same night it gave more zones with an alarm, not fewer. `live-reading-gaps` records the decision, and the engine says why in a comment.
- **One missing source stopped everything.** When a source was down, the live reading wrote nothing for any zone. `live-reading-gaps` made it write the reading and name the missing witness, with no invented figure in its place.
- **Tests passed and the page was broken.** With every test green, the control panel in a real browser showed 20 defects, four of them blocking: the real reading was rejected whole, three views waited for ever, the replay page was laid out wrong, and every map had bands across it at the antimeridian. `control-panel-fixes` fixed them, each rule checked in the browser first.
- **The usage limit.** The engine's task run (28 tasks, over three hours) ended on the monthly usage limit, with its last task, the method document, unmarked. After that every fix was reproduced and measured on a copy first, and Kiro received a bugfix spec with exact values. `housekeeping-fixes` checked the open boxes of the older specs against the code and marked the ones that were done.
- **The headless task tool.** In some CLI sessions the task tool was missing or refused to start a task not marked in progress. One run stopped there. Later briefs told Kiro to write the code itself, task by task, and mark `tasks.md`.
- **Two sessions at once.** The MCP server and the engine design ran at the same time on this repository. Each was given its own folders, and they did not collide.
- **A sandbox limit.** Kiro's sandbox does not let a test open a local port. The five end-to-end tests of the gateway's `--api` mode could not run inside the session that wrote them; they were run outside it and pass.

## Credits and time

From the logs of the CLI sessions. One early session left no log (the design of the witness adapters).

| Spec or work                                                                 | Sessions             | Minutes   | Credits      |
| ---------------------------------------------------------------------------- | -------------------- | --------- | ------------ |
| `workspace`                                                                  | 2                    | 14.8      | 28.30        |
| `witness-adapters`                                                           | 4, one without a log | 23.7      | 78.56        |
| Hooks and agents (no spec)                                                   | 1                    | 6.7       | 11.99        |
| `hook-lint-on-save`                                                          | 2                    | 15.0      | 21.84        |
| `field-witnesses`                                                            | 4                    | 42.3      | 119.76       |
| `detection-engine`, requirements to task list                                | 5                    | 147.1     | 232.22       |
| `detection-engine`, task run                                                 | 1                    | 191.9     | 459.46       |
| `outage-lab`                                                                 | 2                    | 31.5      | 102.68       |
| `observatory-map`                                                            | 3                    | 86.4      | 240.77       |
| `field-kit`                                                                  | 3                    | 72.2      | 157.75       |
| `scoreboard-contract`                                                        | 1                    | 6.6       | 13.03        |
| `replay-catalog`                                                             | 2                    | 31.6      | 71.66        |
| `live-reading`                                                               | 1                    | 28.6      | 78.79        |
| `control-panel`                                                              | 1                    | 32.9      | 85.96        |
| `live-reading-fixes`                                                         | 1                    | 11.5      | 31.57        |
| `engine-recovery-realert`                                                    | 1                    | 23.7      | 26.76        |
| `control-panel-fixes`                                                        | 1                    | 13.8      | 38.29        |
| `live-reading-gaps`                                                          | 1                    | 5.6       | 11.09        |
| `housekeeping-fixes`                                                         | 1                    | 27.5      | 58.29        |
| Live-site fixes (no spec)                                                    | 1                    | 12.6      | 16.85        |
| Clarity pass (no spec, a patch applied)                                      | 1                    | 1.4       | 0.71         |
| Truth pass (no spec, a patch applied)                                        | 1                    | 1.5       | 0.61         |
| Observatory refresh (no spec, a patch applied and one change written)        | 1                    | 5.5       | 13.26        |
| Night observatory (no spec, a patch applied and two changes written)         | 1                    | 6.1       | 8.46         |
| Menu without the territorial monitor (no spec)                               | 1                    | 2.5       | 1.62         |
| Territorial monitor and world view of the devices (no spec, a patch applied) | 1                    | 2.1       | 2.19         |
| **Total measured**                                                           | **44**               | **845.1** | **1,912.48** |

Session by session, in local time. The rows down to 19:01 are 2 December 2026 and the rows from 03:13 are 3 December. The last four rows, from 21:22, are 4 December.

| Session            | Way of working                                   | What was done                                                                                                                                                 | Minutes      | Credits      | Reads        | Edits        | Commands     | Sub-agents   | Property-test runs |
| ------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------ | ------------ | ------------ | ------------ | ------------ | ------------------ |
| 12:05              | Quick Spec                                       | Requirements, design and tasks of the workspace                                                                                                               | 2.6          | 4.93         | 8            | 13           | 1            | 1            | 0                  |
| 12:08              | Quick Spec                                       | Run of the 40 tasks                                                                                                                                           | 12.2         | 23.37        | 66           | 38           | 38           | 34           | 0                  |
| 12:20              | Feature Spec, requirements first                 | Requirements of the witness adapters                                                                                                                          | 1.6          | 2.67         | 1            | 2            | 3            | 1            | 0                  |
| 12:23              | Feature Spec, requirements first                 | Design of the witness adapters                                                                                                                                | not recorded | not recorded | not recorded | not recorded | not recorded | not recorded | not recorded       |
| 12:31              | Vibe, no spec                                    | Five hooks and two custom agents                                                                                                                              | 6.7          | 11.99        | 0            | 20           | 22           | 1            | 0                  |
| 12:39              | Feature Spec, requirements first                 | Tasks of the witness adapters and their run                                                                                                                   | 18.2         | 65.79        | 196          | 63           | 98           | 36           | 9                  |
| 12:58              | Feature Spec, requirements first                 | Closing round after review                                                                                                                                    | 3.9          | 10.10        | 16           | 21           | 6            | 5            | 0                  |
| 13:03              | Bugfix Spec                                      | Bug analysis of the lint hook that never linted                                                                                                               | 1.2          | 2.19         | 0            | 4            | 3            | 1            | 0                  |
| 13:05              | Bugfix Spec                                      | Design, tasks and the fix                                                                                                                                     | 13.8         | 19.65        | 9            | 7            | 33           | 7            | 0                  |
| 13:20              | Feature Spec, requirements first                 | Field witnesses: requirements                                                                                                                                 | 3.5          | 5.79         | 6            | 2            | 6            | 1            | 0                  |
| 13:24              | Feature Spec, requirements first                 | Field witnesses: review answers and design                                                                                                                    | 9.8          | 17.48        | 28           | 6            | 13           | 2            | 0                  |
| 13:35              | Feature Spec, requirements first                 | Field witnesses: call signs kept, task list                                                                                                                   | 10.4         | 21.96        | 37           | 23           | 11           | 3            | 0                  |
| 13:47              | Feature Spec, requirements first                 | Field witnesses: running the tasks                                                                                                                            | 18.6         | 74.53        | 193          | 73           | 107          | 34           | 4                  |
| 14:08              | Feature Spec, requirements first                 | Detection engine: requirements                                                                                                                                | 3.6          | 6.06         | 3            | 2            | 6            | 1            | 0                  |
| 14:16              | Feature Spec, requirements first                 | Detection engine: decisions and requirements analysis                                                                                                         | 11.5         | 16.14        | 21           | 16           | 2            | 2            | 0                  |
| 14:28              | Feature Spec, requirements first                 | Detection engine: design                                                                                                                                      | 23.6         | 17.84        | 18           | 24           | 9            | 2            | 0                  |
| 14:57              | Feature Spec, requirements first                 | Detection engine: design review, model corrections                                                                                                            | 65.5         | 71.86        | 18           | 50           | 67           | 6            | 0                  |
| 15:24              | Quick Spec                                       | Own MCP server and power: spec                                                                                                                                | 8.4          | 11.67        | 12           | 17           | 8            | 5            | 0                  |
| 15:33              | Quick Spec                                       | Own MCP server and power: task execution                                                                                                                      | 23.1         | 91.01        | 262          | 86           | 167          | 38           | 2                  |
| 16:07              | Feature Spec, requirements first                 | Detection engine: decisions and task list                                                                                                                     | 42.9         | 120.32       | 108          | 184          | 61           | 6            | 0                  |
| 16:42              | Feature Spec, requirements first                 | Observatory interface: requirements and design                                                                                                                | 12.5         | 18.81        | 18           | 17           | 12           | 2            | 0                  |
| 16:59              | Feature Spec, task execution                     | Detection engine: running the 28 tasks                                                                                                                        | 191.9        | 459.46       | 397          | 532          | 477          | 32           | 5                  |
| 17:02              | Feature Spec, requirements first                 | Observatory interface: review corrections and task list                                                                                                       | 17.6         | 31.89        | 28           | 28           | 13           | 6            | 0                  |
| 17:21              | Feature Spec, task execution                     | Observatory interface: running the 29 tasks                                                                                                                   | 56.3         | 190.07       | 399          | 419          | 262          | 53           | 12                 |
| 18:18              | Feature Spec, requirements first                 | Field kit (one-line answer, radio gateway and node): requirements, design and tasks                                                                           | 21.7         | 34.97        | 17           | 27           | 39           | 3            | 0                  |
| 18:47              | Task execution                                   | Field kit: one-line answer, radio gateway and node (tasks 1 to 18)                                                                                            | 11.7         | 26.51        | 27           | 46           | 12           | 5            | 0                  |
| 19:01              | Task execution                                   | Field kit: one-line answer, radio gateway and node (tasks 1 to 18), second attempt                                                                            | 38.8         | 96.27        | 126          | 142          | 155          | 17           | 2                  |
| 03:13              | Bugfix Spec                                      | The scoreboard page reads the file the engine writes                                                                                                          | 6.6          | 13.03        | 1            | 5            | 33           | 2            | 0                  |
| 03:22              | Feature Spec, requirements first, then execution | Replay catalogue and one simulation: spec and execution                                                                                                       | 6.6          | 15.74        | 11           | 13           | 24           | 1            | 0                  |
| 03:31              | Task run                                         | Replay catalogue and simulation: remaining tasks                                                                                                              | 25.0         | 55.92        | 17           | 22           | 116          | 1            | 0                  |
| 04:00              | Feature Spec, requirements first, and run        | Live reading: state file, lite pages, one-line answers, Worker and MCP endpoint                                                                               | 28.6         | 78.79        | 3            | 4            | 114          | 3            | 0                  |
| 04:32              | Feature Spec, design first, and run              | Control panel: overview, zones, grid, devices, radio desk                                                                                                     | 32.9         | 85.96        | 6            | 6            | 112          | 1            | 0                  |
| 05:20              | Bugfix Spec                                      | Live reading: fixes after the first real run                                                                                                                  | 11.5         | 31.57        | 4            | 15           | 70           | 2            | 0                  |
| 05:38              | Bugfix Spec                                      | Engine: clean end of an episode and the same-day baseline                                                                                                     | 23.7         | 26.76        | 6            | 6            | 64           | 5            | 0                  |
| 06:15              | Bugfix Spec                                      | Control panel: defects seen in a real browser                                                                                                                 | 13.8         | 38.29        | 5            | 4            | 85           | 4            | 0                  |
| 06:33              | Bugfix Spec                                      | Live reading: a missing witness no longer stops it                                                                                                            | 5.6          | 11.09        | 18           | 4            | 16           | 4            | 0                  |
| 06:42              | Bugfix Spec                                      | Housekeeping: fresh install, gateway, hooks, docs and wording                                                                                                 | 27.5         | 58.29        | 11           | 4            | 114          | 4            | 0                  |
| 16:12              | Vibe, no spec                                    | Live site: the /lite address, one sentence, and the restricted-value check                                                                                    | 12.6         | 16.85        | 6            | 25           | 66           | 0            | 0                  |
| 18:06              | Vibe, no spec                                    | Clarity pass: applied and reviewed a patch prepared outside Kiro                                                                                              | 1.4          | 0.71         | 0            | 0            | 5            | 0            | 0                  |
| 19:15              | Vibe, no spec                                    | Power grid and Accuracy pages: applied and reviewed a patch (late figures marked; why three events were not confirmed)                                        | 1.5          | 0.61         | 0            | 0            | 5            | 0            | 0                  |
| 21:22              | Vibe, no spec                                    | Observatory in two languages: applied a patch, wrote the change for the published site with its test, and the criteria of two specs                           | 5.5          | 13.26        | 0            | 5            | 58           | 0            | 0                  |
| 21:46              | Vibe, no spec                                    | Night observatory on the published site: applied a patch, wrote the map that opens on its areas and the footer with their tests, corrected and added criteria | 6.1          | 8.46         | 0            | 9            | 42           | 0            | 0                  |
| 22:37              | Vibe, no spec                                    | Menu: removed the entry of the territorial monitor, with its tests, and corrected one criterion                                                               | 2.5          | 1.62         | 0            | 0            | 16           | 0            | 0                  |
| 22:51              | Vibe, no spec                                    | Territorial monitor with the mesh and the night observatory, and the countries on the world view: patch applied and checked, and the criteria written         | 2.1          | 2.19         | 0            | 1            | 16           | 0            | 0                  |
| **Total measured** |                                                  |                                                                                                                                                               | **845.1**    | **1912.48**  |              |              |              |              |                    |

## Work done outside Kiro

- The reference analysis: `fixtures/`, `reference/` (targets, verified onsets, time zones) and `reference/METHOD.md`, prepared with scripts outside this repository. They are the targets the code is checked against.
- The steering files, `docs/SOURCES.md`, `.kiro/settings/mcp.json` and `.kiro/settings/sandbox.json`.
- The briefs and the reviews.
- The prose of the `README.md` outside its generated scoreboard block, and the prose of this file outside its generated MCP block.
- The checks before each commit, the commits and the deployment.
- The hero picture of the overview, rendered from the public positions of the devices with a script outside this repository.
- The last two changes to the web application (commits `f06725b` and `56d5f3b`). By then the Kiro credits were nearly spent. The clarity pass over the pages, its five tests and the three zones added to the watch list, and then the marking of late grid figures and the reasons shown for the events that were not confirmed, were written and tried on a copy outside Kiro, with Claude, and rehearsed on the repository. Kiro then applied each patch, ran the four checks and reviewed it against the steering (the sessions of 18:06 and 19:15 in the table above: 1.4 and 1.5 minutes, 0.71 and 0.61 credits). It changed nothing.
- The change of 4 December (commit `a96bc2b`): the two languages, the page of each country, the devices on a map, the replays as pages of their own and the night pictures. It was written and tried on a copy outside Kiro, with other AI coding assistants, and rehearsed on a clone of the repository. In the session of 21:22 of the table above (5.5 minutes, 13.26 credits) Kiro applied the patch, wrote the change that sends a visitor of the published site from the pages of the local monitor to the page of the country, with its test, removed two scripts that ran code this repository does not hold, ran the five checks, reviewed the diff against the steering and wrote 23 criteria in two specs (`observatory-map` and `live-reading`). It also found that `docs/SATELLITE.md` gave three hours where the code waits one; the document was corrected.
- The night observatory of the published site (commit `e6e540a`, 4 December): the page that sets the latest night picture of a country beside a static reference, and the thirty reference pictures with their index. It was written and tried on a copy outside Kiro, with other AI coding assistants, and rehearsed on a clone; the reference pictures were derived from NASA GIBS imagery with a script outside the repository. A Kiro session applied it, wrote the map of a country that opens on its aggregate areas when there is no local monitor and the name in the footer, with their tests, ran the five checks, replaced a short credit line with the one `docs/SOURCES.md` requires, and corrected two criteria and added six in the `observatory-map` spec. It reported one gap it left open: the page shows the source and the dates of each picture and no certainty label.
- The snapshot of device positions (commit `12994a3`, 4 December): sixty data files under `apps/web/public/territory/` and `apps/web/public/monitor/`, exported from the local monitor with a script outside the repository, so that the map of each country shows its devices on the published site. They hold positions, families and observation times, and no live state. No code changed.
- The territorial monitor page and the world view of the devices (commit `33ce997`, 4 December) were written and tried outside Kiro; the Kiro session of 22:51 applied the patch and ran the checks.
- The palette of the night pictures (commit `1f6ba9b`, 4 December): one component and two style rules, written outside Kiro in the last minutes before the deadline and checked with the web suite.
- The schedule of the live-reading workflow, moved to minutes 7, 22, 37 and 52 of the hour (commit `cb82b8e`).
- The job `next` of the live-reading workflow and the two cases of `scripts/live/workflow.test.ts` that pin it. The scheduler of GitHub started none of the scheduled runs of this repository on 3 December, so each run now starts the next one itself.
