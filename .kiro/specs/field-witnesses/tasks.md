# Implementation Plan: field-witnesses

## Overview

Implementation is TypeScript (strict, ES modules, Node 24), as fixed by the design and by the `witness-adapters` spec. Work proceeds in this order: shared types and registry shape first (Requirement 14.2 lists every shared change allowed), then the four adapters (`sensor-community`, `wspr`, `energy-charts`, `ree`) each with its guards, parsers and contract test, then the four Registry_Entries, then the package exports and the parser-table extension of `robustness.property.test.ts`, a checkpoint, the property tests, and a final check.

A new witness is one folder under `packages/adapters/src/`, its contract test and one registry entry. Nothing in `ripe-atlas`, `ioda` or `ripestat` changes (Requirement 14.1).

Each of the seven properties that Requirement 12.10 names (design Properties 1 to 7) is its own optional task, so each can be run and reported separately. Requirement 12.5 (the skip-report invariant) has no property of its own. It is checked inside the Property 4 test. Every other task, including all example and contract tests, is required.

Constraints that apply to every task:

- Do not modify anything under `reference/`, `fixtures/` or `.kiro/steering/` (Requirement 14.5).
- Leave `packages/adapters/src/ripe-atlas`, `ioda` and `ripestat` alone, including their tests. The only edits to existing files are those in Requirement 14.2: `types.ts`, `index.ts`, `registry/witness-registry.ts`, `registry/witness-registry.test.ts` (the id assertion only) and `robustness.property.test.ts` (the parser table only), plus the generators file `test-support/generators.ts`, which property tasks may extend.
- If any change to an existing type, test or file outside that list seems necessary, stop and report the file and the reason before making it (Requirement 14.3). This includes a shared helper in `result.ts`.
- Add no runtime dependency to `packages/adapters` (Requirement 14.6).
- Do not commit. Leave all changes in the working tree.
- No network access, file system access, `Date.now()` or `node:` import in adapter source. Test files may use `node:fs`, `node:path` and `node:zlib` to read fixtures (Requirement 2.2, 11.5).
- Use only the hand-written type guards and the existing `createSkipCounter` and `readInput` helpers from `result.ts`. Add no schema library.
- Put no secret, token, email address or local path in code or tests, and emit no source logo (Requirement 13.5). Never write a `deviceId` to a log.
- Contract tests read fixture facts from the fixtures and `reference/iberia-witnesses.json`, not from literals, except the fixture facts of Requirement 11.18 (Requirement 11.12).

## Tasks

- [x] 1. Shared types and registry shape
  - [x] 1.1 Extend `packages/adapters/src/types.ts`
    - Add `HeartbeatReport { t: number; deviceId: string }` and `HeartbeatWitness { kind: "heartbeat"; devices: readonly DeviceRecord[]; reports: readonly HeartbeatReport[] }`. The type has no field shaped like `DeviceEvent`.
    - Widen the witness type parameter of `AdapterSuccess` and `AdapterResult` to `DeviceWitness | LevelWitness | HeartbeatWitness`.
    - Change `IrregularPoint.value` from `number` to `number | null`.
    - Add `AdapterContext { httpStatus?: number }` (compatible with `exactOptionalPropertyTypes`) and document it as optional. Callers that know the HTTP status of the response pass it. When it is absent the adapter examines the payload only.
    - Extend the documentation comment of `Zone` to say that a Zone is an ISO 3166-1 alpha-2 country code or a Region_Zone (country code, hyphen, one to three upper-case letters or digits), in upper case.
    - Everything must still compile under `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`, and the existing `ripe-atlas`, `ioda` and `ripestat` sources and tests must compile and pass without any edit.
    - _Requirements: 1.1, 1.2, 1.9, 2.16, 2.17, 3.1, 3.8, 14.2, 14.4_

  - [x] 1.2 Widen the registry types in `packages/adapters/src/registry/witness-registry.ts`
    - Widen `RegistryEntry.id` to the union of the seven ids: `"ripe-atlas" | "ioda" | "ripestat" | "sensor-community" | "wspr" | "energy-charts" | "ree"`.
    - Widen `RegistryEntry.kind` to `"device" | "level" | "heartbeat"`.
    - Do not add any entry yet and do not change the three existing entries or the lookup functions.
    - _Requirements: 10.1, 10.2, 10.3, 14.2_

  - [x] 1.3 Update the id assertion in `packages/adapters/src/registry/witness-registry.test.ts`
    - Widen `REQUIRED_IDS` to the seven ids and add the four new credit lines to `EXPECTED_CREDIT_LINES`, exactly as in Requirement 10.7. Change nothing else in the file.
    - This test is expected to fail until task 6 adds the four entries. Do not weaken the assertion to make it pass. Task 8 is the first point where the whole suite must be green.
    - _Requirements: 10.1, 10.7, 14.4_

- [x] 2. sensor-community adapter
  - [x] 2.1 Create `packages/adapters/src/sensor-community/guards.ts`
    - Plain `(x: unknown) => x is T` predicates: `isSensorRecord`, `isSensorReport`, `isLiveReading`.
    - A sensor record needs integer `sensor_id` and `location`, numeric `lat` and `lon` (or null or absent), and optional string `country` and `region`. A report needs integer `sensor_id` and an integer finite `timestamp`. A live reading needs `location.id`, `location.country` and a string `timestamp`. The guards read no measured value and no `sensor_type`.
    - Define the Region_Zone check (upper-case country code, hyphen, one to three upper-case letters or digits) and the country-code check used by the zone rules in this folder. Do not edit another adapter's folder.
    - _Requirements: 2.3, 3.1, 3.5, 4.8, 4.10, 5.5_

  - [x] 2.2 Implement `parseSensorArchive` in `packages/adapters/src/sensor-community/adapter.ts`
    - Signature `parseSensorArchive(sensorsInput: unknown, reportsInput: unknown, context?: AdapterContext)`, accepting parsed JSON or text for each input. Return `AdapterResult<HeartbeatWitness>`.
    - Check `context.httpStatus` first. A status outside 200 to 299 returns `source_error` with a message that holds the status number and no body text, before any body is read. No status means payload only (Requirement 2.16).
    - Return `malformed` for text that does not parse (including text cut before its end) and `unexpected_shape` when either input is not an array. A failure result carries no devices and no reports.
    - Process sensors in ascending `sensor_id` order, so that the output does not depend on input order. Per sensor, in this order: `bad_sensor` (missing or non-integer `sensor_id` or `location`, wrongly typed coordinate), `bad_zone` (present `region` that is not a Region_Zone), `no_zone` (no valid region and no valid country), `duplicate_sensor` (keep the first of a repeated `sensor_id`), `zone_conflict` (the Zone_Of_Device differs from the zone already given to its Location).
    - Zone_Of_Device is the valid `region` when present, otherwise the upper-cased `country`. A device in a Region_Zone is not also counted in its country.
    - One Device_Record per distinct `location`: `deviceId` is the location as a decimal string, `network` null, `isAnchor` false, and `lat` and `lon` taken unaltered from the sensor with the lowest `sensor_id` (null when the source gives none).
    - One Heartbeat_Report per report row whose `sensor_id` is a kept sensor (`t` is `timestamp`, `deviceId` is that sensor's Location). Report rows of several sensors of one Location are all kept. Skip `unknown_sensor` and `bad_report` (missing or non-finite or non-integer `timestamp`, or bad `sensor_id`).
    - Ignore `sensor_type` and every measured value. One Skip_Report covers both inputs, with `read` equal to sensor records plus report records.
    - Sort `devices` by `deviceId` in code-unit order and `reports` by `t`, then `deviceId`. Include every kept device, even one with no report.
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 2.1, 2.2, 2.4 to 2.11, 2.14, 2.15, 2.16, 3.2 to 3.6, 4.1 to 4.12, 13.2_

  - [x] 2.3 Implement `parseSensorLive` in `packages/adapters/src/sensor-community/adapter.ts`
    - Signature `parseSensorLive(input: unknown, context?: AdapterContext)`. Same `source_error`, `malformed` and `unexpected_shape` rules as above. A response that is not a list of readings is `unexpected_shape`.
    - Each reading becomes one Heartbeat_Report: `t` is the reading `timestamp` read as UTC and converted to epoch seconds (wrap date parsing in `try`/`catch`), and `deviceId` is `location.id` as a decimal string.
    - The first sighting of a Location adds a Device_Record whose zone is the upper-cased `location.country`, with `latitude` and `longitude` rounded to one decimal. Zones are countries only. A later reading with a different country for the same Location is `zone_conflict`. A reading with a missing or wrongly typed `location.id`, `location.country` or `timestamp`, or an invalid UTC date-time, is `bad_reading`.
    - Copy no `sensordatavalues`, sensor type or other field. Each reading is one read record.
    - _Requirements: 1.2 to 1.8, 2.4 to 2.11, 2.14 to 2.16, 5.1 to 5.9, 13.2_

  - [x] 2.4 Write the contract test in `packages/adapters/src/sensor-community/adapter.test.ts`
    - For every event folder in `fixtures/sensor-community/`, read `sensors.json.gz` and `reports.json.gz` with `node:zlib` `gunzipSync` and run `parseSensorArchive`. Check: success, every zone is a country code or a Region_Zone, every time is finite, `read = kept + skipped`, no `events` field on the witness, every report belongs to a listed device, every device has a zone, and the devices of each zone listed under `sensorCommunity.zones` in `reference/iberia-witnesses.json` equal its `devices` (expected zones `ES`, `ES-CN`, `ES-IB`).
    - If the folder has no event folder, fail with a message that names `fixtures/sensor-community` (never skip).
    - Inline examples, built in the test, for both parsers: text cut before its end and non-JSON text (`malformed`), wrong top-level shape (`unexpected_shape`), an HTTP status outside 200 to 299 with any body (`source_error`, message without body text), no status gives no `source_error`, and one example for each skip reason named in Requirements 3 to 5 (`bad_sensor`, `bad_zone`, `no_zone`, `duplicate_sensor`, `zone_conflict`, `unknown_sensor`, `bad_report`, `bad_reading`) with the Skip_Report count checked.
    - Live parser examples use small payloads written in the test: UTC conversion, coordinates rounded to one decimal, country-only zones, no copy of `sensordatavalues`.
    - _Requirements: 3.7, 11.1, 11.5 to 11.8, 11.12 to 11.17_

- [x] 3. wspr adapter
  - [x] 3.1 Create `packages/adapters/src/wspr/locator.ts` and `packages/adapters/src/wspr/guards.ts`
    - `locator.ts`: a pure function that converts a four-character Maidenhead locator to the `{ lat, lon }` of its centre, and returns null when the text is not a valid four-character locator. It never throws and never returns a position finer than the locator.
    - `guards.ts`: `isReceiverRecord`, `isWsprReport`, `isWsprResultObject` and `isMetaColumn`, plus a helper that trims and upper-cases a call sign and returns null for a missing, non-string or empty value. Define the Region_Zone and country checks locally in `wspr/`, so that this task does not depend on task 2.1 and each witness stays one folder. Do not edit another adapter's folder.
    - _Requirements: 2.3, 6.1, 6.2, 6.4, 7.2, 7.8, 7.12, 13.3_

  - [x] 3.2 Implement `parseWsprArchive` in `packages/adapters/src/wspr/adapter.ts`
    - Signature `parseWsprArchive(receiversInput: unknown, reportsInput: unknown, context?: AdapterContext)`. Same `source_error`, `malformed` and `unexpected_shape` rules as `parseSensorArchive`.
    - One Device_Record per kept receiver: `deviceId` is the call sign trimmed and upper-cased, zone is the Zone_Of_Device (region if valid, otherwise upper-cased country), `lat` and `lon` are the centre of the four-character `loc` (null when `loc` is absent), `network` null, `isAnchor` false. Skip `bad_receiver` (bad `rx`, or `loc` present and not a four-character locator), `bad_zone`, `no_zone`, and `duplicate_device` (keep the first of a repeated id).
    - One Heartbeat_Report per report row whose trimmed upper-cased `rx` is a kept receiver (`t` is `timestamp`). Skip `unknown_receiver` and `bad_report` (missing or non-finite `timestamp`, or `spots` present and not a positive number).
    - Drop no second reading of a receiver in one slot or one hour. One Skip_Report covers both inputs. Sort `devices` and `reports` as in `parseSensorArchive`. Add nothing about the operator.
    - _Requirements: 1.2 to 1.8, 2.1, 2.2, 2.4 to 2.11, 2.14 to 2.16, 3.2 to 3.6, 6.1 to 6.9, 13.3, 13.4_

  - [x] 3.3 Implement `parseWsprLive` in `packages/adapters/src/wspr/adapter.ts`
    - Signature `parseWsprLive(input: unknown, zone: Zone, context?: AdapterContext)`. Same `source_error` and `malformed` rules. A payload that is not an object whose `meta` and `data` are arrays, or whose `meta` lacks any of `t`, `rx_sign`, `loc`, `n`, is `unexpected_shape`.
    - Find the four columns by `name` in `meta`, never by position, and ignore every other column, including `lat` and `lon`. Read each row of `data` as an array that follows the order of `meta`.
    - Skip a row under `bad_row` when it is not an array, when `rx_sign` is missing, not a string or empty after trimming, when `t` is not a finite JSON number (a date-time string in `t` is skipped), or when `n` is neither a finite JSON number nor a string of decimal digits (both a number and a digit string are kept). `n` is validated and then discarded.
    - `deviceId` is `rx_sign` trimmed and upper-cased, the same function as the archive parser. One Device_Record per distinct id, with the `zone` argument as its zone and the centre of the first four characters of `loc` as its position (null when those characters are not a valid locator). One Heartbeat_Report per distinct pair of `t` and id. No locator longer than four characters reaches the output.
    - Copy no other column, `rows` or `statistics`, and add nothing about the operator.
    - _Requirements: 1.2 to 1.8, 2.1, 2.2, 2.4 to 2.11, 2.14 to 2.16, 7.1 to 7.13, 13.3, 13.4_

  - [x] 3.4 Write the contract test in `packages/adapters/src/wspr/adapter.test.ts`
    - For every event folder in `fixtures/wspr/`, read `receivers.json.gz` and `reports.json.gz` with `gunzipSync` and run `parseWsprArchive`. Check: success, valid zones, finite times, `read = kept + skipped`, no `events` field, every report belongs to a listed device, every device has a zone, the devices per zone of `wspr.zones` in `reference/iberia-witnesses.json` equal its `devices`, every `deviceId` equals the fixture's `rx`, and no locator in the output is longer than four characters.
    - If there is no event folder, fail with a message that names `fixtures/wspr` (never skip).
    - Inline examples for both parsers: `malformed` (cut text, non-JSON), `unexpected_shape`, `source_error` (status outside 200 to 299, message without body text), and one example for each skip reason of Requirements 3, 6 and 7 (`bad_receiver`, `duplicate_device`, `unknown_receiver`, `bad_report`, `bad_zone`, `no_zone`, `bad_row`) with the count checked.
    - Live parser examples: `meta` columns in a different order give the same output, a missing needed column gives `unexpected_shape`, extra columns including `lat` and `lon` give the same output as without them, a date-time string in `t` gives `bad_row`, and `n` as a number and as a digit string are both kept.
    - Identity example: the live parser gives a receiver the same `deviceId` as the archive parser when both read the same call sign in a different letter case and with surrounding spaces.
    - _Requirements: 11.2, 11.5 to 11.9, 11.12 to 11.17, 11.20 to 11.24_

- [x] 4. energy-charts adapter
  - [x] 4.1 Create `packages/adapters/src/energy-charts/guards.ts` and the shared series builder
    - Guards `isPublicPowerResponse`, `isProductionTypeEntry` and `isFrequencyResponse`.
    - A local helper that checks `unix_seconds` is a non-empty list of integers in strictly increasing order (a repeat or a step backwards fails), and builds one series from `unix_seconds`, a `data` array, a `signal` name and a Zone: a regular `LevelSeries` when consecutive times differ by one constant positive step, otherwise an `IrregularSeries` with the same times and values. Nulls stay null.
    - _Requirements: 2.3, 8.1, 8.3, 8.4, 8.5, 8.6_

  - [x] 4.2 Implement `parsePublicPower` and `parseFrequency` in `packages/adapters/src/energy-charts/adapter.ts`
    - Signatures `parsePublicPower(input: unknown, zone: Zone, context?: AdapterContext)` and `parseFrequency(input: unknown, zone: Zone, context?: AdapterContext)`, both returning `AdapterResult<LevelWitness>`. Same `source_error`, `malformed` and `unexpected_shape` rules. An invalid `unix_seconds` is `unexpected_shape`.
    - `parsePublicPower` builds one series per `production_types` entry with `signal` equal to its `name`, keeps duplicate names in input order, and skips an entry under `bad_series` when `name` is not a non-empty string or `data` is not a same-length list of finite numbers and nulls. Each entry is one read record.
    - `parseFrequency` builds one series with `signal` `"frequency"`, counted as one read record.
    - Keep nulls as null, keep every point, stamp every series with the Zone argument, and copy neither `deprecated` nor any other field.
    - _Requirements: 2.1, 2.2, 2.4 to 2.11, 2.14 to 2.16, 8.1 to 8.11_

  - [x] 4.3 Write the contract test in `packages/adapters/src/energy-charts/adapter.test.ts`
    - For every `public_power.<cc>.json` and `frequency.json` under `fixtures/energy-charts/`, check: success, valid zone, finite times, `read = kept + skipped`, the number of nulls of each output series equals the number of nulls of the matching input series, and the series named `Load` has at least one null.
    - Check the fixture facts directly off the parsed files: every series of `public_power.es.json` has 97 points 900 seconds apart, and the frequency series has 241 points one second apart.
    - If there is no event folder, fail with a message that names `fixtures/energy-charts` (never skip).
    - Inline examples: `malformed` (cut text, non-JSON), `unexpected_shape`, `source_error` (message without body text), a repeated time and a time that goes backwards (each `unexpected_shape`), `bad_series`, duplicate names kept in input order, a non-constant step giving an irregular series, and no copy of `deprecated`.
    - _Requirements: 11.3, 11.5, 11.6, 11.10, 11.12 to 11.15, 11.17 to 11.19_

- [x] 5. ree adapter
  - [x] 5.1 Create `packages/adapters/src/ree/guards.ts`
    - Guards `isDemandResponse` (an object whose `values` is a list) and `isDemandRow`, and a check that `lastUpdate` is a string that parses as an ISO 8601 date-time with an offset. A row value is valid when it is a finite number, null or absent.
    - _Requirements: 2.3, 9.8, 9.9, 9.10_

  - [x] 5.2 Implement `parseDemand` and `creditLineFor` in `packages/adapters/src/ree/adapter.ts`
    - Export `REEWitness` (a `LevelWitness` with `certainty: "official"` and `lastUpdate: string`), `parseDemand(input: unknown, zone: Zone, context?: AdapterContext)` and `creditLineFor(entry: RegistryEntry, witness: REEWitness): string`.
    - `parseDemand`: same `source_error` and `malformed` rules. `unexpected_shape` when the payload is not an object with a `values` list, when `lastUpdate` is missing or not an ISO 8601 date-time with an offset (wrap date parsing in `try`/`catch`), or when the `timestamp` values of the kept rows are not strictly increasing.
    - Skip a row under `bad_row` when `timestamp` is missing or not an integer, or when `real`, `forecast` or `scheduled` is present and is neither a finite number nor null. Each row is one read record.
    - Build exactly three irregular series (`real`, `forecast`, `scheduled`) with one point per kept row, in arrival order, no regular grid. A null or absent value becomes null and is never zero. Values are copied exactly as published, with no rescaling, rounding or relabelling.
    - `certainty` is the literal `"official"` and `lastUpdate` is the source string, unaltered. Copy no `source`, `indicator` or `unit`.
    - `creditLineFor` returns `entry.creditLine` with `<date>` replaced by `witness.lastUpdate`. It reads nothing else.
    - Add no parser for the live `apidatos.ree.es` shape.
    - _Requirements: 2.1, 2.2, 2.4 to 2.11, 2.14 to 2.16, 9.1 to 9.14, 13.6_

  - [x] 5.3 Write the contract test in `packages/adapters/src/ree/adapter.test.ts`
    - For every `demand.json` under `fixtures/ree/`, check: success, valid zone, finite times, `read = kept + skipped`, `certainty` is `"official"`, `lastUpdate` equals `redElectrica.lastUpdate` in `reference/iberia-witnesses.json`, and the fixture facts read off the parsed file (61 rows 300 seconds apart, each with a real value).
    - If there is no event folder, fail with a message that names `fixtures/ree` (never skip).
    - Inline examples: `malformed` (cut text, non-JSON), `unexpected_shape` (wrong top level, missing or invalid `lastUpdate`), `source_error` (message without body text), a repeated timestamp and a timestamp that goes backwards (each `unexpected_shape`), `bad_row`, a null and an absent value kept as null, rows kept in arrival order with no synthesised grid, and no copy of `source`, `indicator` or `unit`.
    - The registry-linked assertions on `creditLineFor` are added in task 6.5, after the `ree` entry exists.
    - _Requirements: 11.4, 11.5, 11.6, 11.11 to 11.15, 11.17 to 11.19_

- [x] 6. Registry entries
  - [x] 6.1 Add the `sensor-community` entry to `WITNESS_REGISTRY`
    - Append `{ id: "sensor-community", kind: "heartbeat", signals: [{ signal: "sensor-community", family: "citizen-sensors" }], creditLine: "Data: Sensor.Community (DbCL 1.0 / ODbL)", maxAgeSeconds: 900, storable: true }`.
    - Append; do not reorder or change the three existing entries.
    - _Requirements: 10.1, 10.2, 10.4, 10.7, 10.8, 10.9, 10.11_

  - [x] 6.2 Add the `wspr` entry to `WITNESS_REGISTRY`
    - Append `{ id: "wspr", kind: "heartbeat", signals: [{ signal: "wspr", family: "radio" }], creditLine: "Data: wspr.live, from WSPRnet reports", maxAgeSeconds: 900, storable: true }`.
    - _Requirements: 10.1, 10.2, 10.4, 10.7, 10.8, 10.9, 10.11_

  - [x] 6.3 Add the `energy-charts` entry to `WITNESS_REGISTRY`
    - Append an entry with `kind: "level"`, `creditLine: "Data: energy-charts.info"`, `maxAgeSeconds: 1800`, `storable: true`, and one Signal_Entry in the Family `grid` for each production type name of `fixtures/energy-charts/iberia/public_power.es.json` (the 19 names listed in the design) plus `frequency`.
    - `lookupSignal` for an `energy-charts` signal without an entry must return `undefined` and no default Family.
    - _Requirements: 10.1, 10.3, 10.4, 10.5, 10.7, 10.8, 10.9, 10.10, 10.11_

  - [x] 6.4 Add the `ree` entry to `WITNESS_REGISTRY`
    - Append an entry with `kind: "level"`, signals `real`, `forecast` and `scheduled` in the Family `grid`, `creditLine: "Source: Red Eléctrica de España. Last updated <date>"`, `maxAgeSeconds: 900`, `storable: true`.
    - `energy-charts` and `ree` share the Family `grid`. The Families `citizen-sensors`, `radio` and `grid` must differ from every Family of the three existing entries.
    - _Requirements: 10.1, 10.3, 10.4, 10.6, 10.7, 10.8, 10.9, 10.11_

  - [x] 6.5 Add the registry-linked contract assertions
    - In `packages/adapters/src/energy-charts/adapter.test.ts`, check that the registry signals of `energy-charts` equal the production type names found in `public_power.es.json` plus `frequency`, and that `lookupSignal` returns `undefined` for an unknown `energy-charts` signal.
    - In `packages/adapters/src/ree/adapter.test.ts`, check that `creditLineFor(findEntry("ree"), witness)` holds the `lastUpdate` date and no `<date>` placeholder, and that it works with another entry whose credit line holds `<date>`.
    - _Requirements: 10.5, 10.10, 11.11, 13.6_

- [x] 7. Package exports and parser-table extension
  - [x] 7.1 Wire the exports in `packages/adapters/src/index.ts`
    - Add exports of `parseSensorArchive`, `parseSensorLive`, `parseWsprArchive`, `parseWsprLive`, `parsePublicPower`, `parseFrequency`, `parseDemand`, `creditLineFor` and the `REEWitness` type. The new types in `types.ts` are already exported through the existing `export *`.
    - Run the existing `boundaries.test.ts` to confirm that none of the new source files imports from `apps/` or `scripts/`, uses a `node:` module, or calls `fetch` or `Date.now()`.
    - _Requirements: 2.2, 14.2_

  - [x] 7.2 Extend the parser table of `packages/adapters/src/robustness.property.test.ts`
    - Add the six new parsers (`parseSensorArchive`, `parseSensorLive`, `parseWsprArchive`, `parseWsprLive`, `parsePublicPower`, `parseFrequency` and `parseDemand`) to the existing table, each with one hand-written valid payload, so that every text prefix of that payload must return an `AdapterResult` and throw nothing. Widen the `assertAdapterResult` helper types to accept `HeartbeatWitness`.
    - Change only the table and the helper types. Leave the existing three-parser tests and their behaviour unchanged. Fast-check generators for the new payloads belong to the optional Property 4 task (9.4).
    - Name this change in the final report.
    - _Requirements: 2.4, 12.4, 12.11, 14.2, 14.4_

- [x] 8. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Property tests
  - Each sub-task is optional and independent, so it can be run and reported on its own. Use fast-check with at least 100 runs per property. Name every file `*.property.test.ts` and keep it next to the code it tests. Tag each test with `// Feature: field-witnesses, Property N: ...` as in the design.
  - Shared generators live in `packages/adapters/src/test-support/generators.ts`. A property task extends that file and adds only what it needs. It contains no network, file system or time access.
  - _Requirements: 12.9, 12.10_

  - [x]* 9.1 Write property test for heartbeat confluence
    - **Property 1: Heartbeat confluence**
    - Files: `packages/adapters/src/sensor-community/adapter.property.test.ts` and `packages/adapters/src/wspr/adapter.property.test.ts`. Add generators for valid sensor and WSPR receiver and report inputs (mixed region and country zones, duplicate ids, zone conflicts). Any permutation of the reports gives a deeply equal `AdapterResult` from `parseSensorArchive` and from `parseWsprArchive`.
    - **Validates: Requirements 1.6, 2.11, 12.1**

  - [x]* 9.2 Write property test for heartbeat output invariant
    - **Property 2: Heartbeat output invariant**
    - Same two files as 9.1. For generated inputs accepted by either archive parser, every report names a `deviceId` that is in `devices`, and every device has a non-empty zone that is a country code or a Region_Zone.
    - **Validates: Requirements 1.2, 1.7, 3.1, 3.2, 12.2**

  - [x]* 9.3 Write property test for level series shape preservation
    - **Property 3: Level series shape preservation**
    - File: `packages/adapters/src/energy-charts/series-shape.property.test.ts`, one test parameterised over `parsePublicPower`, `parseFrequency` and `parseDemand`. Add generators for level payloads (null positions, series count, row count). Each output series has as many points as its input series, with the same times in the same order, and a null or absent input value gives a null at the same position.
    - **Validates: Requirements 8.4, 8.5, 9.1, 9.4, 9.5, 9.6, 12.3**

  - [x]* 9.4 Write property test for robustness on truncated and malformed input
    - **Property 4: Robustness on truncated and malformed input**
    - File: `packages/adapters/src/robustness.property.test.ts` (extends the table of task 7.2 with fast-check generators of valid payloads for the six parsers, and reuses `prefixesOf`). For every text prefix of a valid payload, each parser returns an `AdapterResult` and throws nothing. Every generated success also satisfies `read = kept + skipped` (Requirement 12.5, no separate property).
    - **Validates: Requirements 2.4, 2.5, 2.6, 12.4, 12.5**

  - [x]* 9.5 Write property test for call sign identity
    - **Property 5: Call sign identity is a pure function of the call sign**
    - File: `packages/adapters/src/wspr/identity.property.test.ts`. Generate call signs with mixed case and surrounding whitespace. Two call signs equal after trimming and upper-casing get the same `deviceId`, and two that differ get different ones, in both `parseWsprArchive` and `parseWsprLive`.
    - **Validates: Requirements 7.6, 12.6**

  - [x]* 9.6 Write property test for receiver identity across payloads
    - **Property 6: Receiver identity agrees across payloads**
    - Same file as 9.5, as its own `test.prop` block. For pairs of an archive-shaped payload and a WSPR_Result_Object that share a receiver, both parsers give that receiver the same `deviceId`.
    - **Validates: Requirements 7.6, 12.7**

  - [x]* 9.7 Write property test for locator length
    - **Property 7: No locator longer than four characters**
    - Same file as 9.5, as its own `test.prop` block. Generate locators of varying length, including some longer than four characters. No locator, and no position finer than a four-character locator, reaches the output of either WSPR parser.
    - **Validates: Requirements 7.8, 13.3, 12.8**

- [x] 10. Final check - lint, typecheck and tests
  - Run `npm run lint`, `npm run typecheck` and `npm test`, and fix any failure in the files this spec created or changed. Do not edit `reference/`, `fixtures/` or `.kiro/steering/` to make a check pass.
  - Run `git status` and confirm that the only existing files changed are `types.ts`, `index.ts`, `registry/witness-registry.ts`, `registry/witness-registry.test.ts`, `robustness.property.test.ts` and `test-support/generators.ts` under `packages/adapters/src/`. Confirm that `ripe-atlas`, `ioda` and `ripestat` are untouched and that `packages/adapters/package.json` gained no dependency.
  - In the final report, name the two changes to existing tests (the id assertion in `witness-registry.test.ts` and the parser table of `robustness.property.test.ts`). Do not commit.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 2.2, 14.1, 14.2, 14.4, 14.5, 14.6_

## Notes

- Tasks marked with `*` are optional property tests. Each of the seven properties has its own task so it can be run and reported separately (Requirement 12.10). The skip-report invariant (Requirement 12.5) is checked inside Property 4.
- Property numbering: design Properties 1 to 4 correspond to Requirement 12.1 to 12.4, and design Properties 5 to 7 correspond to Requirement 12.6 to 12.8. Requirement 12.5 has no design property of its own.
- Contract tests of these four witnesses fail, and never skip, when their fixture folder has no event folder (Requirement 11.17). The `ioda` and `ripestat` contract tests of the earlier spec skip, because those fixtures are not committed.
- The context argument is an optional trailing `AdapterContext` on every new parser. The design shows signatures without it, so the first parser tasks add it as the design describes in "Approved shared changes".
- Task 1.3 makes `witness-registry.test.ts` fail until task 6 adds the four entries. This is intended.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "2.1", "3.1", "4.1", "5.1"] },
    { "id": 2, "tasks": ["2.2", "3.2", "4.2", "5.2"] },
    { "id": 3, "tasks": ["2.3", "3.3"] },
    { "id": 4, "tasks": ["2.4", "3.4", "4.3", "5.3"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["6.2"] },
    { "id": 7, "tasks": ["6.3"] },
    { "id": 8, "tasks": ["6.4"] },
    { "id": 9, "tasks": ["6.5", "7.1", "7.2"] },
    { "id": 10, "tasks": ["8"] },
    { "id": 11, "tasks": ["9.1"] },
    { "id": 12, "tasks": ["9.2"] },
    { "id": 13, "tasks": ["9.3"] },
    { "id": 14, "tasks": ["9.4"] },
    { "id": 15, "tasks": ["9.5"] },
    { "id": 16, "tasks": ["9.6"] },
    { "id": 17, "tasks": ["9.7"] },
    { "id": 18, "tasks": ["10"] }
  ]
}
```
