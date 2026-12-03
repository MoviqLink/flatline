# Flatline

An open observatory that detects electrical blackouts from the outside, by fusing devices and signals that go quiet when the power fails. It asks no utility.

Built with Kiro for Kiroween 2026, category Frankenstein.

## What it does today

- **Replays** 13 recorded events in 17 countries, five minutes at a time, on a night map with every witness, its source and its certainty.
- **Detects** per zone and five-minute bin: a level (quiet, watch, confirmed), the probability of an outage and the share of witnesses dark. "Confirmed" needs two independent witness blocks.
- **Attributes** a confirmed disruption to one of three kinds: `electrical`, `internet_disruption` or `undetermined`. The word "blackout" is used only for `electrical`.
- **Proves** itself with a scoreboard that `npm run validate` regenerates from data.
- **Simulates** a large blackout and its recovery, always labelled as a simulation.
- **Answers in one line** of plain text per zone, for low-rate radio, with a gateway program and a node program. Both are designs: not tested on air, and no node has been built. See `docs/RADIO.md` and `docs/NODE.md`.
- **Reads the present**: `npm run live:snapshot` runs the same engine over the hours that end now and writes the live reading as plain files: a JSON state, the one-line answer of every zone and a text page under 15 KB that needs no JavaScript. A scheduled workflow refreshes them.
- **Answers software**: the Worker serves the same reading as JSON and through a read-only Model Context Protocol endpoint at `/mcp`. See `docs/API.md`.

## Run it

Node 24 (pinned in `.nvmrc`).

```sh
npm install           # install the workspace
npm test              # unit and property tests
npm run lint          # ESLint and Prettier
npm run typecheck     # TypeScript, all packages
npm run build         # compile all packages

npm run fixtures:fetch   # fetch the IODA and RIPEstat data that may not be committed
npm run build:catalog    # build the replay bundles of catalog/ from the recordings
npm run live:snapshot    # fetch the last hours from the public sources and write the live reading to live-out/
npm run validate         # run the engine over every recording; writes validation/scoreboard.json and SCOREBOARD.md
npm run mcp              # start the Outage Lab MCP server (stdio)
npm run mcp:docs         # regenerate the MCP section of docs/KIRO.md

npm run dev --workspace @flatline/web     # the web app, locally
npm run build --workspace @flatline/web   # the static site
node apps/radio/src/main.ts --replay <bundle-file> --at <time>   # the radio gateway on a replay file
```

`npm run validate` needs the fetched data; without it the comparisons that use IODA and RIPEstat cannot run.

## How it knows what it knows

Each witness is a population of devices or a signal tied to a zone: internet measurement probes, internet observatory signals, routing tables, citizen air sensors, amateur radio receivers and grid operator data. Witnesses that share infrastructure form one block, because their errors are correlated. The engine compares each witness with its own normal behaviour, turns the difference into evidence, and fuses the evidence across independent blocks. A source that cannot be reached is not evidence of an outage.

Every figure is a Fact: a value, a unit, a source, the time observed, the time retrieved and a certainty (`official`, `measured`, `inferred` or `reference`). Before any code was written, reference values were computed by hand for each event (`reference/`). The engine must reproduce them, and agents cannot edit them. The full method, its assumptions and its known weaknesses are in [`docs/METHOD.md`](docs/METHOD.md).

## Scoreboard

<!-- scoreboard:start -->

Copied from `validation/scoreboard.json`, generated 2026-12-02T19:18:56Z, settings hash `a9472404`.

| Figure                                             | Value                                                             | Certainty |
| -------------------------------------------------- | ----------------------------------------------------------------- | --------- |
| Reference comparisons                              | 1,250 pass, 0 fail                                                | reference |
| Events reaching watch                              | 11 of 13                                                          | inferred  |
| Events reaching confirmed                          | 10 of 13                                                          | inferred  |
| Median delay to watch, from the verified onset     | 60 s                                                              | inferred  |
| Median delay to confirmed, from the verified onset | 90 s                                                              | inferred  |
| Confirmed false alarms in control weeks            | 25 in 16,592 zone-hours: 1.507 per 1,000 (95 % upper limit 2.104) | inferred  |
| Confirmed false alarms of the electrical kind      | 0 (95 % upper limit 0.181 per 1,000)                              | measured  |
| Target for confirmed false alarms                  | 0.100 per 1,000 zone-hours: **not met**                           |           |

Missed: Puerto Rico and Bangladesh. Cuba reached watch only. Full tables, ablation and controls: `validation/SCOREBOARD.md`.
<!-- scoreboard:end -->

## Declared limits

- The detector does not meet its own false-alarm target. No setting was changed after the measurement windows were run.
- The calibration factor rests on saturation, on very few crossings.
- The attribution is uncalibrated. "Electrical" needs grid data, which only three of the 13 events have.
- No count of customers without power: the unit is the share of witnesses dark.
- Flatline never estimates when power will return and never predicts a blackout.
- Recordings stop three hours after each onset, so recorded replays do not show a recovery. Only the labelled simulation does.
- The radio gateway and the node are designs, not field results.
- The live reading uses internet probes, routing and connectivity signals and grid demand. Air sensors and radio receivers are not in the live reading yet.

## Sources and licence

Data comes from RIPE Atlas, IODA, RIPEstat, Sensor.Community, WSPR (wspr.live), energy-charts and Red Eléctrica de España, each under its own terms, with its credit line shown in the app. IODA and RIPEstat data is read from the source and never committed. Terms, endpoints and credit lines: [`docs/SOURCES.md`](docs/SOURCES.md).

Code: MIT (`LICENSE`). Third-party data keeps the terms of its source. Some sources allow non-commercial use only.

## Built with Kiro

Kiro wrote the application code, spec by spec: eleven specs, five hooks, seven steering files, an MCP server and a power of its own. How, with what went wrong and what it cost: [`docs/KIRO.md`](docs/KIRO.md).
