# How Kiro was used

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

<!-- mcp-docs:start -->
<!-- Generated by scripts/mcp-docs.ts. Inputs: mcp/outage-lab (in-memory), reference/, fixtures/, validation/scoreboard.json, .kiro/settings/mcp.json. Run `npm run mcp:docs` to refresh. Do not edit by hand. -->

## MCP

Outage Lab is an MCP server (`mcp/outage-lab`, started with `npm run mcp`). It gives the agent real data windows, the reference targets and the engine's own figures, so a witness or a statistic is built against recorded data and not against memory. Every answer below was produced by the tool on this repository. Long lists are cut to three items.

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
        { "zone": "ES", "witnesses": ["ripe-atlas", "ioda", "ripestat", "... 4 more"] },
        { "zone": "PT", "witnesses": ["ripe-atlas", "ioda", "ripestat", "... 3 more"] }
      ]
    },
    {
      "id": "chile",
      "onset": "2025-02-25T18:16:00.000Z",
      "countries": ["CL"],
      "fixtures": [{ "zone": "CL", "witnesses": ["ripe-atlas", "ioda", "ripestat"] }]
    },
    {
      "id": "ecuador",
      "onset": "2024-06-19T20:17:00.000Z",
      "countries": ["EC"],
      "fixtures": [{ "zone": "EC", "witnesses": ["ripe-atlas", "ioda", "ripestat"] }]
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
      "fixtures": "present"
    },
    {
      "id": "ripestat",
      "kind": "level",
      "families": ["routing"],
      "maxAgeSeconds": 21600,
      "storable": false,
      "creditLine": "Data: RIPEstat (RIPE NCC)",
      "fixtures": "present"
    },
    "... 4 more"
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
    "settingsHash": "a9472404",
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
        "value": 10.607521697203472,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "upperLimit95": {
        "value": 12.020067023151627,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "alarms": {
        "value": 176,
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
        "value": 1.5067502410800386,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "upperLimit95": {
        "value": 2.104392488544122,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "alarms": {
        "value": 25,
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
        "value": 1.5067502410800386,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "upperLimit95": {
        "value": 2.104392488544122,
        "unit": "alarms per 1,000 zone-hours",
        "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
        "observedAt": "2025-07-04T12:51:00.000Z",
        "retrievedAt": "<time of the last validate run>",
        "certainty": "inferred"
      },
      "alarms": {
        "value": 25,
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
    "falseBlackoutAlarms": {
      "value": 0,
      "unit": "count",
      "sourceId": ["energy-charts", "ioda", "ripe-atlas", "... 1 more"],
      "observedAt": "2025-07-04T12:51:00.000Z",
      "retrievedAt": "<time of the last validate run>",
      "certainty": "measured"
    },
    "medianDelaySecondsToWatch": {
      "value": 60,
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
