# Flatline

Flatline is an open observatory that detects disruptions by combining public signals from connected devices, internet infrastructure and power grids.

Built with Kiro for Kiroween 2026, category Frankenstein.

**Hosted observatory:** [Flatline](https://flatline-observatory.nycrec-7k2.workers.dev). For low bandwidth, open [the text dashboard](https://flatline-observatory.nycrec-7k2.workers.dev/lite/) or read [the JSON state](https://flatline-observatory.nycrec-7k2.workers.dev/api/v1/state.json).

## Explore the observatory

| View                               | What you can see                                                                                                                                                                                                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Incidents · /incidencias           | A world map and directory of the 30 monitored territories. The reading time is visible, and the map turns grey when the last snapshot expires.                                                                                                                                         |
| Power grid · /grid                 | Country dashboards with up to 48 hours of demand and generation where the operator publishes them. Each figure retains its time and source. Generation mix, installed power and cross-border flows appear where available.                                                             |
| Connected devices · /devices       | A world device atlas and country views for probes, stations and other public sources. Open device groups and individual cards to inspect their readings.                                                                                                                               |
| Territorial monitor · /monitor     | In the local service, the country selector is shared between the interactive connectivity map and the night observatory. Zoom in to inspect groups and device cards over the heat layer. Compare the latest usable VIIRS image with a dated reference or another territory.            |
| Blackout history · /history        | 13 recorded events across 17 countries and a labelled simulation. The standalone replay consoles show the timeline, connectivity and available electricity data.                                                                                                                       |
| Accuracy · /scoreboard             | 10 of 13 historical events confirmed, with a median confirmation time of 1 min 30 s. Each confirmed case shows its timing, first confirmation in UTC and supporting signal families. Four cards explain Kalman filtering, CUSUM, the hidden Markov model and the Wald sequential test. |
| Radio and agents · /radio, /agents | A one-line text response for low-bandwidth links and read-only access through HTTP JSON, MCP and A2A.                                                                                                                                                                                  |

The web is available in English and Spanish. The footer links to Credits, Contact and Privacy. The [UPS guide](apps/web/public/guides/ups.html) explains how to record transfers to battery power locally with Network UPS Tools.

## Run it

Use Node.js 24, pinned in [.nvmrc](.nvmrc).

```sh
npm ci
npm run -s typecheck
npm run -s lint
npm test
(cd apps/web && npx vitest run --config vitest.config.ts)
npm -w @flatline/web run build
```

For frontend development, run `npm -w @flatline/web run dev`. For the full local preview, a working copy with the separate territorial monitor can serve the build and saved data at `http://127.0.0.1:5367/`. Run `npm run monitor -- --offline` to browse saved readings or `npm run monitor -- --live` to collect new ones. `/monitor/v1/status.json` reports the local collection mode and current jobs.

The hosted Worker serves the static build and reads the public snapshot files from `LIVE_ORIGIN`. The [live-reading workflow](.github/workflows/live-reading.yml) targets a 15-minute cadence and publishes snapshots to the `live` branch. The local territorial service and its private state are separate from that deployment.

| Command                  | Purpose                                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `npm run build:catalog`  | Generate replay bundles from the recorded inputs.                                                                |
| `npm run fixtures:fetch` | Fetch the IODA and RIPEstat validation inputs for local use.                                                     |
| `npm run validate`       | Regenerate the historical validation report using the fetched inputs.                                            |
| `npm run live:snapshot`  | Collect public observations and write a live snapshot to `live-out/`.                                            |
| `npm run mcp`            | Start the Outage Lab MCP server over standard I/O.                                                               |
| `npm run node:serve`     | Run the field gateway with its optional local UPS journal. See the [field gateway guide](docs/FIELD-GATEWAY.md). |

## How it knows what it knows

Each witness is a population of devices or a signal tied to a zone: internet measurement probes, internet observatory signals, routing tables, citizen air sensors, amateur radio receivers and grid operator data. Witnesses that share infrastructure form one block, because their errors are correlated. The engine compares each witness with its own normal behaviour, turns the difference into evidence, and fuses the evidence across independent blocks. A source that cannot be reached is not evidence of an outage.

Every figure is a Fact: a value, a unit, a source, the time observed, the time retrieved and a certainty (`official`, `measured`, `inferred` or `reference`). Before any code was written, reference values were computed by hand for each event (`reference/`). The engine must reproduce them, and agents cannot edit them. The full method, its assumptions and its known weaknesses are in [`docs/METHOD.md`](docs/METHOD.md).

## Scoreboard

<!-- scoreboard:start -->

Generated by `npm run validate` from `validation/scoreboard.json`, settings hash `059ce654`.

| Figure                                             | Value                                                             | Certainty |
| -------------------------------------------------- | ----------------------------------------------------------------- | --------- |
| Reference comparisons                              | 1,250 pass, 0 fail                                                | reference |
| Events reaching watch                              | 11 of 13                                                          | inferred  |
| Events reaching confirmed                          | 10 of 13                                                          | inferred  |
| Median delay to watch, from the verified onset     | 120 s                                                             | inferred  |
| Median delay to confirmed, from the verified onset | 90 s                                                              | inferred  |
| Confirmed false alarms in control weeks            | 11 in 16,592 zone-hours: 0.663 per 1,000 (95 % upper limit 1.097) | inferred  |
| Confirmed false alarms of the electrical kind      | 0 (95 % upper limit 0.181 per 1,000)                              | measured  |
| Target for confirmed false alarms                  | 0.100 per 1,000 zone-hours: **not met**                           |           |

Not detected: Puerto Rico and Bangladesh. Cuba reached watch only. Full tables, ablation and controls: `validation/SCOREBOARD.md`.
<!-- scoreboard:end -->

## Declared limits

- The detector does not meet its own false-alarm target. No setting was changed after the measurement windows were run.
- The calibration factor rests on very few crossings in the earlier-week windows (`validation/scoreboard.json#calibration`).
- The attribution is uncalibrated. "Electrical" needs grid data, which only three of the 13 events have.
- No count of customers without power: the unit is the share of witnesses dark.
- Flatline never estimates when power will return and never predicts a blackout.
- Recordings stop three hours after each onset, so recorded replays do not show a recovery. Only the labelled simulation does.
- The field gateway was verified over loopback HTTP with simulated connectivity failures and synthetic UPS statuses. On-air radio tests, a Starlink interruption on site and physical UPS transfers remain unverified.
- The live reading weighs internet probes, routing and connectivity signals and grid demand. Air sensors and radio receivers are counted in it (how many report now, of those seen lately; receivers worldwide only) and the detector does not weigh them there: they were recorded for one past event and no control week, so their false-alarm rate was not measured.

## What's next

- **Build a 48-hour timeline.** Record probe connection losses, directly observed mains losses across multiple sites, and fault notices published by distributors as separate events. Keep each event's observation time, source and certainty.
- **Take the volunteer UPS pilot into the field.** The NUT observer and local gateway already record transfers and restoration with simulated UPS states and a simulated loss of the upstream connection. Test both transitions on a physical UPS and check that the local journal and gateway remain accessible during a real link outage.
- **Test statistical improvements.** Model the intervals between reports for each device, scan neighboring areas for correlated changes, and use a hierarchical beta-binomial model for devices that share a provider. Compare detection delays and false alarms with the current detector on the same recorded events and control periods.
- **Extend coverage worldwide.** Add countries and device families as their public data and terms allow. Document each source's coverage, observation time, and known power and connection dependencies.

## Sources and licence

Data comes from RIPE Atlas, IODA, RIPEstat, Sensor.Community, WSPR (wspr.live), energy-charts and Red Eléctrica de España, each under its own terms, with its credit line shown in the app. IODA and RIPEstat data is read from the source and never committed. Terms, endpoints and credit lines: [`docs/SOURCES.md`](docs/SOURCES.md).

Code: MIT (`LICENSE`). Third-party data keeps the terms of its source. Some sources allow non-commercial use only.

## Built with Kiro

Development used Kiro specs, steering files, hooks, custom agents, property tests, MCP and a Kiro power. The [.kiro directory](.kiro/) contains the project workflow. [Kiro development notes](docs/KIRO.md) describe how the tools were used. Later release work also used coding assistants to review, test and refine the local website.
