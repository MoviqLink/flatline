# Requirements Document

## Introduction

This feature turns the raw payloads of three open sources (RIPE Atlas, IODA, RIPEstat) into two common shapes that the detection engine can use without knowing where the data came from: the Device_Witness shape (devices that are reporting or silent) and the Level_Witness shape (a number per time bin for a zone).

Scope: the three adapters in `packages/adapters`, the Witness_Registry, the contract tests against `fixtures/`, the property tests, and the `npm run fixtures:fetch` script. Zones are countries in this spec. Out of scope: other witnesses (air sensors, radio, grid data), detection, and the UI.

Facts used by this spec, taken from `docs/SOURCES.md`, `fixtures/README.md` and `reference/METHOD.md`:

- The RIPE Atlas probe archive is an object `{ meta, objects[] }`. Each object has `id`, `country_code`, `asn_v4`, `status_name`, `is_anchor`, `latitude` and `longitude`.
- The RIPE Atlas connection log is an array of `{ timestamp, prb_id, event: "connect" | "disconnect", asn }`. The `asn` is null on many `connect` records.
- An IODA response has `data` as a list whose items are a series or a list of series. A series has `datasource`, `from`, `step` and `values`.
- A RIPEstat response has `data.stats[]`. Each item has `timeline[0].starttime` and the counters `v4_prefixes_ris`, `v6_prefixes_ris` and `asns_ris`. The value `-1` means no value.

Acceptance of the adapters against `reference/expected.json` belongs to the next spec, where the engine must reproduce that file from the output of these adapters.

## Glossary

- **Adapter**: A pure function that turns the parsed payload of one source into an Adapter_Result.
- **Adapter_Result**: The value an Adapter returns. It is either a success holding a witness output plus a Skip_Report, or a typed Adapter_Error.
- **Adapter_Error**: A typed value with a `code` from a closed set (`malformed`, `unexpected_shape`, `source_error`) and a message in English. It describes a payload that cannot be used. `malformed` means the text does not parse as JSON. `unexpected_shape` means the JSON parses but has a shape the Adapter does not understand. `source_error` means the payload parses and the source itself reports a failure.
- **Skip_Report**: A record of how many input records an Adapter read, how many it kept, and how many it skipped for each reason.
- **Device_Witness**: A witness made of devices that are either reporting or silent. It has a Population and a stream of Device_Events.
- **Population**: For one Device_Witness and one zone, the count of devices that were up at the snapshot, together with the Device_Record of each device.
- **Device_Record**: `{ deviceId, zone, network, lat, lon, isAnchor }` for one device. The `lat` and `lon` are the rounded values that the source provides, or null when the source provides none.
- **Device_Event**: `{ t, deviceId, zone, network, kind }` where `kind` is `"up"` or `"down"`, `t` is UTC epoch seconds, and `network` is a number or null, kept exactly as the source record gives it.
- **Level_Witness**: A witness that gives a number per time bin for a zone.
- **Level_Series**: `{ zone, signal, from, step, values }` with `null` for a missing bin, or an Irregular_Series.
- **Irregular_Series**: `{ zone, signal, points }` where `points` is a list of `{ t, value }`, used when the source has no fixed step.
- **Zone**: A country, written as an ISO 3166-1 alpha-2 code.
- **Network**: The autonomous system number of a device or record, or null when unknown.
- **Witness_Registry**: The table that lists every Adapter with its Registry_Entry.
- **Registry_Entry**: `{ id, kind, signals, creditLine, maxAgeSeconds, storable }` for one Adapter, where `signals` is a non-empty list of Signal_Entry.
- **Signal_Entry**: `{ signal, family }` for one signal that an Adapter produces. For a Device_Witness the `signal` is the Adapter id.
- **Family**: A group of signals whose evidence is treated as independent of the evidence of every other Family when the engine fuses it. A Family belongs to a signal, not to an Adapter, because one response can hold signals of different Families.
- **Credit_Line**: The attribution text of a source, exactly as written in the "Credit line shown in the app" column of `docs/SOURCES.md`.
- **Contract_Test**: A test that runs an Adapter against every matching file in `fixtures/` and checks the shape of the output.
- **Fixture_Fetcher**: The script behind `npm run fixtures:fetch`, located in `scripts/`.
- **Events_File**: `reference/events.json`, which lists each event id, its `assumedOnsetUtc` and its countries.
- **Event_Window**: The interval `[onset - 5 h, onset + 3 h)` of an event, with `onset` taken from the Events_File.
- **Adapters_Package**: The workspace package `packages/adapters`.
- **Property_Test**: A fast-check test in a file named `*.property.test.ts` next to the code it tests.

## Requirements

### Requirement 1: Common witness shapes

**User Story:** As an engine developer, I want every source to arrive in one of two common shapes, so that the engine works without knowing the source.

#### Acceptance Criteria

1. THE Adapters_Package SHALL export TypeScript types for Device_Witness, Population, Device_Record, Device_Event, Level_Series, Irregular_Series, Skip_Report, Adapter_Error and Adapter_Result.
2. THE Adapters_Package SHALL express every time value as UTC epoch seconds in a number.
3. THE Adapters_Package SHALL express every Zone as an ISO 3166-1 alpha-2 code in upper case.
4. THE Adapters_Package SHALL define Device_Event `kind` as the closed set `"up"` and `"down"`.
5. THE Adapters_Package SHALL define Level_Series `values` as an array of numbers and nulls whose position `i` stands for the time `from + i × step`.
6. THE Adapters_Package SHALL compile under TypeScript `strict`.

### Requirement 2: Adapter purity and package boundaries

**User Story:** As a maintainer, I want adapters to be pure, so that they run unchanged in Node, in a Cloudflare Worker and in the browser.

#### Acceptance Criteria

1. THE Adapter SHALL take the parsed JSON value (or the text of the payload) and its context as arguments and SHALL return an Adapter_Result.
2. THE Adapters_Package SHALL contain no network call, no file system access and no call to `Date.now()`.
3. THE Adapters_Package SHALL contain no import from `apps/`, `scripts/` or any Node-only module.
4. WHEN an Adapter needs the current time or a reference time, THE Adapter SHALL receive that time as an argument.
5. WHEN the same input is given twice, THE Adapter SHALL return deeply equal results.
6. THE Adapters_Package SHALL keep one folder per witness, and each folder SHALL hold its parser, its fixtures reference and its Contract_Test.

### Requirement 3: Input validation and failure behaviour

**User Story:** As an operator, I want parsers that never crash on bad input, so that one broken payload cannot stop the collector.

#### Acceptance Criteria

1. THE Adapter SHALL validate external input with hand-written type guards and SHALL use no schema library.
2. IF an Adapter receives text that does not parse as JSON, including text that is cut before its structure is complete, THEN THE Adapter SHALL return an Adapter_Error with code `malformed`.
3. IF an Adapter receives a payload that parses and whose top-level shape differs from the expected shape of its source, THEN THE Adapter SHALL return an Adapter_Error with code `unexpected_shape`.
4. IF an Adapter receives a payload that parses and in which the source reports a failure, THEN THE Adapter SHALL return an Adapter_Error with code `source_error`.
5. IF a single record inside an otherwise valid payload has a missing or wrongly typed field, THEN THE Adapter SHALL skip that record and SHALL count it in the Skip_Report under a named reason.
6. THE Adapter SHALL return an Adapter_Result for every input and SHALL throw no exception.
7. IF an Adapter returns an Adapter_Error, THEN THE Adapter SHALL return no Device_Event, no Population and no Level_Series in that result.
8. THE Adapter_Result SHALL keep a source that cannot be read (an Adapter_Error of any code) distinct from devices that went quiet (Device_Events of kind `"down"`), and SHALL keep the code `source_error` distinct from the code `unexpected_shape`.
9. THE Skip_Report SHALL satisfy `read = kept + skipped` for every Adapter_Result.

### Requirement 4: Witness registry

**User Story:** As an engine developer, I want one registry that describes each witness, so that fusion, staleness and storage rules are read from data.

#### Acceptance Criteria

1. THE Witness_Registry SHALL hold one Registry_Entry for each of the Adapters `ripe-atlas`, `ioda` and `ripestat`.
2. THE Registry_Entry SHALL hold `id`, `kind` (`"device"` or `"level"`), `signals`, `creditLine`, `maxAgeSeconds` and `storable`, where `signals` lists every signal of the Adapter as a Signal_Entry with its own `family`.
3. THE Registry_Entry SHALL hold the Credit_Line of its source exactly as written in `docs/SOURCES.md`: "Data: RIPE Atlas (RIPE NCC)" for `ripe-atlas`, "Data: IODA, Georgia Institute of Technology" for `ioda`, and "Data: RIPEstat (RIPE NCC)" for `ripestat`.
4. THE Registry_Entry SHALL set `storable` to true for `ripe-atlas` and to false for `ioda` and `ripestat`.
5. THE Witness_Registry SHALL assign a Family to every signal of every Adapter, such that two signals share a Family only when they share infrastructure.
6. THE Witness_Registry SHALL assign the signals of `ripestat` and the `bgp` signal of `ioda` to the same routing Family, because both read BGP routing data.
7. THE Witness_Registry SHALL list each IODA datasource that the `ioda` Adapter can return (`ping-slash24`, `bgp`, `merit-nt`, `gtr` and `gtr-norm`) as its own Signal_Entry, so that one `ioda` response can feed signals of different Families.
8. WHEN the `ioda` Adapter returns a Level_Series whose `signal` has no Signal_Entry, THE Witness_Registry SHALL expose that lack as an absent lookup result and SHALL not assign a default Family.
9. THE Witness_Registry SHALL set `maxAgeSeconds` to a positive integer for every entry.
10. WHEN a new witness is added, THE Witness_Registry SHALL need exactly one new Registry_Entry and no change to existing entries.
11. THE Witness_Registry SHALL be exported as a typed constant that the engine and the apps can read.

### Requirement 5: RIPE Atlas adapter

**User Story:** As an engine developer, I want RIPE Atlas probes as a Device_Witness, so that the engine can count how many probes of a country went quiet.

#### Acceptance Criteria

1. WHEN a valid probe archive is given, THE ripe-atlas Adapter SHALL return one Device_Record for each probe that has a `country_code`, with `deviceId` equal to the probe `id`, `zone` equal to the upper-cased `country_code`, `network` equal to `asn_v4`, and `lat` and `lon` equal to the archive values, or null when the archive gives none.
2. WHEN a valid probe archive is given, THE ripe-atlas Adapter SHALL compute the Population of each Zone as the number of probes with `status_name` equal to `"Connected"`.
3. WHEN a probe has no `country_code`, THE ripe-atlas Adapter SHALL leave that probe out of the output and SHALL count it in the Skip_Report under the reason `no_country`.
4. WHEN a valid connection log and a probe archive are given, THE ripe-atlas Adapter SHALL turn each record with `event` equal to `"disconnect"` into a Device_Event of kind `"down"` and each record with `event` equal to `"connect"` into a Device_Event of kind `"up"`.
5. WHEN a connection record names a probe present in the probe archive, THE ripe-atlas Adapter SHALL set the Device_Event `zone` to the zone of that probe.
6. WHEN a connection record has a non-null `asn`, THE ripe-atlas Adapter SHALL set the Device_Event `network` to that `asn`.
7. WHEN a connection record has a null `asn`, THE ripe-atlas Adapter SHALL set the Device_Event `network` to null and SHALL not fill it from the probe archive, so that the engine can count the distinct non-null `asn` values of the records as `reference/METHOD.md` requires.
8. IF a connection record names a probe that is absent from the probe archive or has no country, THEN THE ripe-atlas Adapter SHALL leave that record out of the events and SHALL count it in the Skip_Report under the reason `unknown_probe`.
9. IF a connection record has an `event` value other than `"connect"` or `"disconnect"`, THEN THE ripe-atlas Adapter SHALL skip that record and SHALL count it in the Skip_Report under the reason `unknown_event`.
10. THE ripe-atlas Adapter SHALL return the Device_Events sorted by `t` ascending, then by `deviceId` ascending, then by `kind`, so that the order does not depend on the order of the input.
11. WHEN a probe has several `down` records in one window, THE ripe-atlas Adapter SHALL keep every record as a separate Device_Event and SHALL leave the counting of distinct devices to the engine.
12. THE ripe-atlas Adapter SHALL keep the rounded latitude and longitude of each probe in the Device_Record and SHALL not alter their precision.
13. WHEN the same ripe-atlas payload contains a probe `id` twice, THE ripe-atlas Adapter SHALL keep the first occurrence and SHALL count the other in the Skip_Report under the reason `duplicate_device`.
14. WHEN a probe has a `country_code` and its `latitude` or `longitude` is absent or null, THE ripe-atlas Adapter SHALL keep that probe, SHALL count it in the Population when its `status_name` is `"Connected"`, and SHALL set `lat` and `lon` of its Device_Record to null, because `reference/METHOD.md` counts probes by country and never reads coordinates.
15. WHEN a probe record has an `id` that is missing or not a number, or has a field of the wrong type, THE ripe-atlas Adapter SHALL leave that probe out of the output and SHALL count it in the Skip_Report under the reason `bad_probe`.
16. THE ripe-atlas Adapter SHALL use exactly these Skip_Report reasons for the probe archive: `no_country` for a probe without a country, `duplicate_device` for a repeated id, and `bad_probe` for a probe whose id is missing or not a number or whose fields have the wrong type.

### Requirement 6: IODA adapter

**User Story:** As an engine developer, I want each IODA datasource as its own Level_Series, so that the engine can compare ping, routing and telescope signals.

#### Acceptance Criteria

1. WHEN a valid IODA signals response and a Zone are given, THE ioda Adapter SHALL return one Level_Series for each series whose `values` is an array of numbers and nulls, with `signal` equal to the `datasource`, and `from`, `step` and `values` equal to the series fields.
2. WHEN an item of `data` is a list of series, THE ioda Adapter SHALL read every series in that list in the same way as a series found directly in `data`.
3. WHEN a series has `values` that contain a list or an object, THE ioda Adapter SHALL leave that series out of the output and SHALL count it in the Skip_Report under the reason `nested_values`.
4. IF a series has a missing or non-numeric `from` or a missing or non-positive `step`, THEN THE ioda Adapter SHALL skip that series and SHALL count it in the Skip_Report under the reason `bad_series_header`.
5. WHEN the response `error` field is not null, THE ioda Adapter SHALL return an Adapter_Error with code `source_error`.
6. THE ioda Adapter SHALL keep each null value of a series as null and SHALL not replace it with zero.
7. WHEN two series have the same `datasource` in one response, THE ioda Adapter SHALL return both and SHALL keep their input order.
8. THE ioda Adapter SHALL not copy any other field of the response into its output, so that the output holds only the figures the engine needs.

### Requirement 7: RIPEstat adapter

**User Story:** As an engine developer, I want routed prefixes and origin networks as irregular points, so that the engine can see whether routes stay intact in an outage.

#### Acceptance Criteria

1. WHEN a valid RIPEstat country-routing-stats response and a Zone are given, THE ripestat Adapter SHALL return one Irregular_Series for each of the signals `v4_prefixes_ris`, `v6_prefixes_ris` and `asns_ris`.
2. THE ripestat Adapter SHALL set the `t` of each point to the `timeline[0].starttime` of its `stats` item, read as UTC and converted to epoch seconds.
3. WHEN a counter has the value `-1` or null in a `stats` item, THE ripestat Adapter SHALL leave that point out of the series and SHALL count it in the Skip_Report under the reason `no_value`.
4. IF a `stats` item has no `timeline` or an empty `timeline` or a `starttime` that is not a valid date-time, THEN THE ripestat Adapter SHALL skip that item and SHALL count it in the Skip_Report under the reason `bad_timeline`.
5. WHEN a response holds a single `stats` item, THE ripestat Adapter SHALL return series that each hold at most one point and SHALL return no error.
6. THE ripestat Adapter SHALL return the points of each series sorted by `t` ascending.
7. IF the response `status` is not `"ok"`, THEN THE ripestat Adapter SHALL return an Adapter_Error with code `source_error`.
8. THE ripestat Adapter SHALL not copy any other field of the response into its output.

### Requirement 8: Contract tests against fixtures

**User Story:** As a maintainer, I want each adapter tested against the recorded payloads, so that a change in an adapter cannot silently break a real payload.

#### Acceptance Criteria

1. THE Contract_Test of the ripe-atlas Adapter SHALL run the Adapter on the `connections.json.gz` and `probes.json.gz` files of every event folder in `fixtures/ripe-atlas/`.
2. THE Contract_Test of the ioda Adapter SHALL run the Adapter on every `<CC>.json` and `<CC>.minus{1,2,3}w.json` file in `fixtures/ioda/`.
3. THE Contract_Test of the ripestat Adapter SHALL run the Adapter on every `<CC>.json` file in `fixtures/ripestat/`.
4. WHEN a fixture file is read, THE Contract_Test SHALL read gzip files with `node:zlib` and SHALL pass parsed JSON to the Adapter.
5. THE Contract_Test SHALL check, for every fixture file, that the Adapter_Result is a success, that every Zone is an ISO 3166-1 alpha-2 code, that every time value is a finite number, and that the Skip_Report satisfies `read = kept + skipped`.
6. THE Contract_Test of the ripe-atlas Adapter SHALL check, for every event folder, that, for every country listed in an event of the Events_File, the connected count of its Population equals `probesConnected` in `reference/expected.json`. Cuba (CU) has no probes in its archive, and its reference count is zero.
7. THE Contract_Test of the ioda Adapter SHALL check that, for every event file `<CC>.json`, the output holds at least one Level_Series with `signal` equal to `"ping-slash24"` and at least one with `signal` equal to `"bgp"`. Control files `<CC>.minus{1,2,3}w.json` SHALL satisfy every other check of criterion 5 but MAY lack either signal, because the source returned no `ping-slash24` series for some control weeks (`fixtures/ioda/pakistan/PK.minus3w.json` and `fixtures/ioda/srilanka/LK.minus2w.json`).
8. IF `fixtures/ioda` is absent or empty, THEN THE Contract_Test of the ioda Adapter SHALL be skipped with a message that names `npm run fixtures:fetch`.
9. IF `fixtures/ripestat` is absent or empty, THEN THE Contract_Test of the ripestat Adapter SHALL be skipped with a message that names `npm run fixtures:fetch`.
10. THE Contract_Test SHALL make no network request.
11. THE Contract_Test SHALL include for each Adapter at least one example each for a payload cut before its end (code `malformed`), a payload that is not JSON (code `malformed`), a payload with an unexpected shape (code `unexpected_shape`) and, for `ioda` and `ripestat`, a payload in which the source reports a failure (code `source_error`), and SHALL check the Adapter_Error code.
12. THE Contract_Test of the ripe-atlas Adapter SHALL check that the skip counts for a fixture are reported and that the number of Device_Events plus the skipped records equals the number of connection records read.

### Requirement 9: Fixture fetcher

**User Story:** As a contributor, I want one command that downloads the non-redistributable fixtures, so that I can rerun the validation without committing third-party payloads.

#### Acceptance Criteria

1. THE Fixture_Fetcher SHALL be reachable through `npm run fixtures:fetch` and SHALL live in `scripts/`.
2. WHEN `npm run fixtures:fetch` runs, THE Fixture_Fetcher SHALL read the Events_File and SHALL compute the Event_Window of each event from `assumedOnsetUtc`.
3. WHEN `npm run fixtures:fetch` runs, THE Fixture_Fetcher SHALL download, for each event and each country in that event, the IODA signals response for the Event_Window into `fixtures/ioda/<event>/<CC>.json`.
4. WHEN `npm run fixtures:fetch` runs, THE Fixture_Fetcher SHALL download the IODA signals response for the same hours one, two and three weeks earlier into `fixtures/ioda/<event>/<CC>.minus1w.json`, `<CC>.minus2w.json` and `<CC>.minus3w.json`.
5. WHEN `npm run fixtures:fetch` runs, THE Fixture_Fetcher SHALL download, for each event and each country in that event, the RIPEstat response for the Event_Window with resolution `5m` into `fixtures/ripestat/<event>/<CC>.json`.
6. THE Fixture_Fetcher SHALL send the RIPEstat parameter `sourceapp` with the project identifier on every RIPEstat request.
7. THE Fixture_Fetcher SHALL wait a fixed pause between two consecutive requests to the same host.
8. IF a target file already exists, THEN THE Fixture_Fetcher SHALL leave that file unchanged and SHALL report it as skipped.
9. IF a request fails or returns a non-success status, THEN THE Fixture_Fetcher SHALL write no file for that request, SHALL report the failure with the URL path and status, and SHALL continue with the next request.
10. WHEN the run ends, THE Fixture_Fetcher SHALL print the count of files downloaded, skipped and failed, and SHALL exit with a non-zero code when at least one request failed.
11. THE Fixture_Fetcher SHALL write no file outside `fixtures/ioda/` and `fixtures/ripestat/`.
12. THE Fixture_Fetcher SHALL need no API key and SHALL store no secret.
13. THE repository SHALL keep `fixtures/ioda/` and `fixtures/ripestat/` in `.gitignore`.
14. THE Fixture_Fetcher SHALL take its `fetch` function and its pause function as arguments and SHALL call no global `fetch`.
15. THE Fixture_Fetcher SHALL be tested with a fake `fetch` function that makes no network request, covering the download, skip, failure and exit-code behaviour of criteria 8 to 10.
16. THE build machine SHALL not run `npm run fixtures:fetch` during this spec, because the build machine cannot reach the source hosts.

### Requirement 10: Property tests

**User Story:** As a maintainer, I want properties checked over generated inputs, so that edge cases in real payloads are found before users find them.

#### Acceptance Criteria

1. FOR ALL valid payloads of each Adapter and for every prefix of that payload text, THE Adapter SHALL return an Adapter_Result and throw no exception (robustness property).
2. FOR ALL valid connection logs, a permutation of the records SHALL give an equal ripe-atlas Adapter_Result (confluence property).
3. FOR ALL connection logs, THE ripe-atlas Adapter SHALL return a count of Device_Events that is less than or equal to the count of records read (invariant property).
4. FOR ALL probe archives and connection logs, every Zone in the ripe-atlas output SHALL be an ISO 3166-1 alpha-2 code that is present in the Population (invariant property).
5. FOR ALL generated payloads of each Adapter, THE Skip_Report SHALL satisfy `read = kept + skipped` (invariant property).
6. FOR ALL Level_Series returned by the ioda Adapter, THE series SHALL have the same number of values as the source series (invariant property).
7. FOR ALL Irregular_Series returned by the ripestat Adapter, the points SHALL be sorted by `t` ascending and SHALL hold no value equal to `-1` or null (invariant property).
8. FOR ALL generated payloads, applying an Adapter twice to the same input SHALL give deeply equal results (idempotence property).
9. THE Property_Tests SHALL sit next to the code in files named `*.property.test.ts`.
10. THE Property_Tests SHALL use fast-check.
11. THE task list SHALL give each Property_Test its own optional task.

### Requirement 11: Privacy and licence handling in adapter output

**User Story:** As a project owner, I want the adapters to respect the data and privacy rules, so that no private detail and no non-redistributable payload leaves the engine.

#### Acceptance Criteria

1. THE ripe-atlas Adapter SHALL output the `deviceId` for counting only, and no consumer of the Adapter output SHALL show a `deviceId` to a user.
2. THE Adapters_Package SHALL carry no fixture or generated file that holds an unreduced IODA or RIPEstat payload.
3. THE ioda Adapter and THE ripestat Adapter SHALL return only series values and the source name, with no copy of the raw response.
4. WHEN an Adapter result is exposed together with its Registry_Entry, THE Witness_Registry SHALL provide the Credit_Line for that result.
5. THE Adapters_Package SHALL include no source logo and no third-party brand image.
6. THE Adapters_Package SHALL include no secret, token, email address or local path in its code or tests.
