# Bugfix Requirements Document

## Introduction

The first real run of `npm run live:snapshot` (3 December 2026, 03:41:50 UTC, 27 zones) received answers from every source and then stopped with `live snapshot failed, nothing written: a raw value of a witness that may not be stored is in live/state.json`. Replaying that run with the recorded replies showed one false alarm in the leak check, three replies that were read wrong without any error, one wrong reference in the `grid` part, and three faults in the Worker.

The leak was not real. Every IODA and RIPEstat value of the recorded replies was shifted by +0.3141 and the snapshot was run again. None of the 2,928 shifted values appeared among the 169,384 numbers of the 84 files.

Root cause: the live code was written and tested against reply shapes that the sources do not use. The tests invented fields (probe `latitude` and `longitude`), drew only doubles in the leak property, and never used an origin that stays silent or answers 404.

Defects: the leak check (bug 1), Red Eléctrica read as missing (bug 2), RIPE Atlas positions lost (bug 3), energy-charts countries without data reported as failures (bug 4), a grid reference that is not the engine's (bug 5), and the Worker's timeout, 404 and preflight (bug 6). Every test uses invented values in the real reply shapes. No IODA or RIPEstat value appears in any test, fixture or doc.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN a written file holds the year of a date, a hex colour, a CSS size or a time, and a restricted (IODA) value equals one of those digit runs THEN the system finds the value in that file and stops the snapshot.

1.2 WHEN an IODA integer of 2000 or above equals a level value, a device count `n`, or a silent count of a storable witness of the same reading (RIPE Atlas, energy-charts, Red Eléctrica) THEN the system treats the number as restricted and stops the snapshot, although the storable witness gave it.

1.3 WHEN Red Eléctrica answers THEN the system stores the JSON:API reply as-is, `parseDemand` returns `unexpected_shape`, the loader drops it silently, `missingWitnesses` holds `ree` and `sources.ree.note` says "No payload in this snapshot. Never seen."

1.4 WHEN the Red Eléctrica window is requested THEN the system sends `start_date` and `end_date` as UTC wall-clock times, the API reads them as Madrid wall-clock times, and the window is one hour early in winter and two in summer (the run asked `2026-12-02T19:40` and received points from 18:40 UTC to 02:40 UTC).

1.5 WHEN a source answered but its reply gave the engine nothing THEN the system says "No payload in this snapshot." in the note of that source.

1.6 WHEN the live RIPE Atlas probes endpoint answers THEN the system copies `latitude` and `longitude`, which that endpoint does not have, so every probe has no position and `beaconCells` is empty in all 96 bins.

1.7 WHEN energy-charts answers HTTP 400 or 404 for `public_power` of a country it does not serve (AL and ME on the recorded run) THEN the system reports the zone as a failure in the note of the source (`AL: HTTP 400; ME: HTTP 404`).

1.8 WHEN the `grid` part of a zone is built THEN the system takes as `reference` the median of the first 54 bins of the window, which is not what the engine compares the latest demand with, so every zone gets the same `observedAt` and a quiet night is compared with the evening (ratios 0.77 to 0.91).

1.9 WHEN the origin of the Worker never answers THEN the Worker gives no response, because the origin request has no timeout.

1.10 WHEN the origin answers 404 for a file THEN the Worker answers 503 "not available right now", for example `GET /api/v1/line/XX.txt`.

1.11 WHEN a page of another origin sends `OPTIONS` to `/mcp`, `/live/*`, `/api/*` or `/lite*` THEN the Worker answers 405, so a browser cannot post a JSON body or the `mcp-protocol-version` header to `/mcp`.

### Expected Behavior (Correct)

2.1 WHEN the leak check collects numbers from a text THEN the system SHALL first remove ISO dates with an optional time (`YYYY-MM-DD`, `YYYY-MM-DDTHH:MM[:SS[.fff]][Z|±HH:MM]`, and the same with a space instead of `T`), bare times `HH:MM[:SS]`, hex colours (`#` and 3 to 8 hex digits) and whole `<style>…</style>` blocks, and SHALL still find a restricted value written as data anywhere (JSON number, HTML text, line).

2.2 WHEN the restricted values are built THEN the system SHALL drop every value that a storable witness of the same `BuildInput` also produced: the level values of non-IODA families, and for device observations `n`, the silent count and `n` minus the silent count, each also summed per family and bin over all zones. The threshold of `distinctive` SHALL stay as it is.

2.3 WHEN Red Eléctrica answers with its JSON:API reply THEN the system SHALL reshape it before storing it into the recorded demand file shape: `lastUpdate` from `data.attributes["last-update"]` unaltered, `unit` `"MW"`, and `values[]` of `{ timestamp, real, forecast, scheduled }` merged by instant, with `timestamp` in UTC epoch seconds parsed from each `datetime` with its own offset. `real` SHALL come from the entry titled `"Real"`, `forecast` from `"Prevista"`, `scheduled` from `"Programada"`; `"Programada total"` SHALL be ignored. A reply of any other shape SHALL be stored unchanged, so that the adapter names it. With the reply read, ES SHALL show the demand of `real`, the `grid` facts from that series SHALL carry `sourceId ["ree"]` (a `Load` series keeps `["energy-charts"]`), and the credit line SHALL be "Source: Red Eléctrica de España. Last updated <last-update>".

2.4 WHEN the Red Eléctrica window is requested THEN the system SHALL send `start_date` and `end_date` as the window bounds converted to the wall-clock time of `Europe/Madrid` (24-hour clock), formatted `YYYY-MM-DDTHH:MM`, and keep `time_trunc=hour`. For the recorded window this is `start_date=2026-12-02T20:40&end_date=2026-12-03T04:40`.

2.5 WHEN a source answered but its payload gave the engine nothing THEN the system SHALL give the note "It answered, but its reply could not be read."

2.6 WHEN the live RIPE Atlas probes endpoint answers THEN the system SHALL read `latitude` as `geometry.coordinates[1]` and `longitude` as `geometry.coordinates[0]` when `geometry.type` is `"Point"`, else leave them absent, and the testkit SHALL serve probes in that real shape, so that a whole-snapshot test over fake probes gets at least one beacon cell.

2.7 WHEN energy-charts answers HTTP 400 or 404 for `public_power` THEN the system SHALL record the zone in an optional `absent` map of `SourceResult` with the reason `"energy-charts has no data for this zone (HTTP 400)."` (or 404), SHALL keep it out of the failure note, and SHALL give its `grid` entry the no-feed shape with that reason as `note`. Any other status SHALL stay a failure. The system SHALL keep asking those countries.

2.8 WHEN the `grid` part of a zone is built THEN the system SHALL set `reference` to `sameDayBaseline(points, t, OBSERVATORY_WINDOW, settings)` of `@flatline/engine` at the bin `t` of the latest published demand, over that zone's demand series with the committed settings, with `observedAt` equal to `t` and `ratio` equal to demand over reference. WHEN the engine has no baseline there (`no_baseline`, `baseline_too_short`, or a median of 0) THEN `reference`, `ratio` and `baseline` SHALL be `null` and `demand` and `series` SHALL stay. `GridZone.reference` and `GridZone.ratio` SHALL be `Fact | null`, the validator SHALL accept null for those two only, `docs/API.md` SHALL be regenerated with `npm run live:docs`, `REFERENCE_BINS` and `scripts/live/stats.ts` SHALL be removed, and `scripts/live/to-state.ts` SHALL stay at 150 lines or fewer.

2.9 WHEN the Worker requests the origin THEN the system SHALL attach `AbortSignal.timeout(ORIGIN_TIMEOUT_MS)` with `ORIGIN_TIMEOUT_MS = 8000` exported from `env.ts`, and a timeout SHALL be answered 503 with the existing sentence.

2.10 WHEN the origin answers 404 THEN the Worker SHALL answer 404 with the plain sentence "There is no such file in the live reading." Any other failure SHALL stay 503. MCP tools SHALL still read a 404 as "not available".

2.11 WHEN `OPTIONS` arrives on `/mcp`, `/live/*`, `/api/*` or `/lite*` THEN the Worker SHALL answer 204 with `access-control-allow-origin: *`, `access-control-allow-methods: GET, HEAD, POST, OPTIONS`, `access-control-allow-headers: content-type, accept, mcp-protocol-version` and `access-control-max-age: 86400`.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a restricted value is written as data (a JSON number, HTML text, a line) in a file THEN the system SHALL CONTINUE TO find it and stop the snapshot, and the existing properties of `no-raw.property.test.ts` SHALL CONTINUE TO pass unchanged.

3.2 WHEN a restricted value is not produced by any storable witness of the same reading THEN the system SHALL CONTINUE TO keep it restricted, with the same `distinctive` threshold.

3.3 WHEN Red Eléctrica answers a reply of an unknown shape THEN the system SHALL CONTINUE TO reject it in the adapter with `unexpected_shape`.

3.4 WHEN a zone has no grid operator feed, or energy-charts fails with a status other than 400 and 404 THEN the system SHALL CONTINUE TO give the existing no-feed shape or the failure note.

3.5 WHEN the engine has a baseline for a zone THEN the `grid` part SHALL CONTINUE TO carry `demand`, `series` and `baseline`, and every other part of `live/state.json` SHALL CONTINUE TO have the same shape.

3.6 WHEN `GET` or `HEAD` asks the Worker for a file that the origin has THEN the system SHALL CONTINUE TO answer 200 with the body, the content type and the cache header, every method except `GET`, `HEAD` and `OPTIONS` on the files SHALL CONTINUE TO get 405, and every method except `POST` and `OPTIONS` on `/mcp` SHALL CONTINUE TO get 405.

3.7 WHEN the MCP tools ask for a file THEN the system SHALL CONTINUE TO give their existing answers, and `packages/engine`, `packages/adapters`, `packages/compact`, `reference/`, `validation/`, `catalog/`, the settings file, `apps/web`, `apps/radio`, the workflow, `scripts/live/zones.json` and `docs/KIRO.md` SHALL CONTINUE TO be unchanged, and the endpoints SHALL CONTINUE TO be the same apart from the two REE time parameters.
