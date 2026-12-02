# Requirements Document

## Introduction

This feature adds four witnesses that have nothing to do with internet measurement: citizen air sensors (Sensor.Community), amateur radio receivers (WSPR), generation and frequency data (energy-charts) and the grid operator's own demand curve (Red Eléctrica de España). Together with the three adapters of the `witness-adapters` spec they give the engine sources that were never designed to work together.

The feature also tests the rule in `structure.md`: a new witness is one adapter folder, its fixtures, a contract test and one registry entry, and nothing else changes. The only shared code this spec may touch is the minimum listed in Requirement 14.

It introduces a third common shape, the Heartbeat_Witness. Its devices only report while they are alive, so the adapter never emits a "down" event. The engine works out silence from the reports (see "Heartbeat witness" in `science.md` and "Heartbeat statistic" in `reference/METHOD.md`).

Scope: the four adapters in `packages/adapters`, their parsers, the Heartbeat_Witness types, four Registry_Entries, contract tests against `fixtures/sensor-community`, `fixtures/wspr`, `fixtures/energy-charts` and `fixtures/ree`, and seven property tests. Out of scope: detection, the reference statistics (the engine computes them in a later spec), fetching or recording fixtures, the live Red Eléctrica parser (it belongs to the live spec) and the UI.

Facts used by this spec, taken from `docs/SOURCES.md`, `fixtures/README.md`, `reference/METHOD.md` and the fixture files:

- `fixtures/sensor-community/<event>/sensors.json.gz` is an array of `{ sensor_id, sensor_type, location, lat, lon, country, region }`, with `lat` and `lon` rounded to one decimal and `region` null or a code such as `ES-IB`. `reports.json.gz` is an array of `{ sensor_id, timestamp }` with `timestamp` in epoch seconds. The real archive is one CSV per sensor and day, and the fixture is a reduced JSON re-encoding of it with the same field names. The fixture is treated as its own input shape.
- The Sensor.Community live API (`/airrohr/v1/filter/country=<CC>`) returns an array of readings. Each reading carries a sensor, a location and a timestamp.
- `fixtures/wspr/<event>/receivers.json.gz` is an array of `{ rx, loc, country, region }` where `rx` is the call sign of the receiver as the source publishes it, trimmed and in upper case (for example `CT1ETL/1`), and `loc` is a four-character locator. `reports.json.gz` is an array of `{ rx, timestamp, spots }` with one row per receiver and two-minute slot, where `rx` is the same call sign. The fixtures were regenerated so that `rx` holds the call sign; field names, shape and row counts are unchanged (16 receivers and 1135 report rows in `iberia`). `reference/iberia-witnesses.json` is unchanged, so the contract values stay the same.
- The WSPR SQL endpoint (`https://db1.wspr.live/?query=<SQL>`) answers, in a recorded live response, with a JSON object that has `meta` (an array of `{ name, type }`), `data` (an array of rows, each row an array in the order of `meta`), `rows` (a number) and `statistics`. The query is ours. In the recording, `meta` lists in this order: `t` (UInt32, epoch seconds because the query asks for it), `rx_sign` (LowCardinality(String), the receiving call sign), `loc` (LowCardinality(String), the four-character receiver locator) and `n` (UInt64, the number of spots). The query asks for four columns, so `lat` and `lon` are not in the response; an earlier six-column recording is superseded, and a parser that meets extra columns still ignores them by name. With `FORMAT JSONCompact`, which the query names, `data` rows are arrays; with `FORMAT JSON` they would be objects. `t` and `n` are JSON numbers and `rx_sign` and `loc` are strings. The response may carry further top-level keys, such as `rows_before_limit_at_least`, which the parser ignores. The server can send a 64-bit integer such as `n` as a JSON number or as a string of digits. The recording itself stays outside the repository; a reduced copy in `fixtures/wspr/` is what the Contract_Test reads. The call sign is public: the operator transmits it and the source publishes it, and it is the only stable key of a receiver (see `privacy.md` and `docs/SOURCES.md`).
- No shape of an error body is known for any source. This spec therefore relies on the HTTP status for `source_error` and on the shape of a 2xx body for `unexpected_shape`.
- `fixtures/energy-charts/<event>/public_power.<cc>.json` is `{ unix_seconds[], production_types[] { name, data[] }, deprecated }` with null for an unpublished value. In the recorded file every series has 97 points, 900 seconds apart. `frequency.json` is `{ unix_seconds[], data[], deprecated }` with 241 points, one second apart. These counts and steps were checked against the files and are facts of the fixtures, not rules of the adapter.
- `fixtures/ree/<event>/demand.json` is `{ source, indicator, lastUpdate, unit, values[] { timestamp, forecast, scheduled, real } }` where `timestamp` is an integer of epoch seconds. In the recorded file there are 61 rows, 300 seconds apart, and every row has a real value. This reduced shape is the only Red Eléctrica input shape in this spec. The live `apidatos.ree.es` response (`included[].attributes.values[]`) is not parsed here; the live parser belongs to the live spec.
- In the Iberian fixtures the Sensor.Community zones are `ES` (26 locations), `ES-IB` (19) and `ES-CN` (2). The Balearic and Canary Islands kept power on 28 April 2025 and are the control of this event.

## Glossary

- **Adapter**: A pure function that turns the parsed payload of one source into an Adapter_Result. Defined by the `witness-adapters` spec.
- **Adapter_Result**, **Adapter_Error**, **Skip_Report**, **Device_Record**, **Level_Series**, **Witness_Registry**, **Registry_Entry**, **Signal_Entry**, **Family**, **Credit_Line**, **Contract_Test**, **Property_Test**, **Zone**: As defined in the `witness-adapters` spec, except where Requirement 3 extends Zone.
- **Heartbeat_Witness**: The third common shape. It holds `{ devices, reports }`, where `devices` is a list of Device_Record and `reports` is a list of Heartbeat_Report. It holds no Device_Event.
- **Heartbeat_Report**: `{ t, deviceId }`, the fact that a device reported at time `t` (UTC epoch seconds).
- **Heartbeat_Adapter**: An Adapter that returns a Heartbeat_Witness. The `sensor-community` and `wspr` Adapters are Heartbeat_Adapters.
- **Sensor_Archive_Parser**: The parser of the reduced Sensor.Community shape in `fixtures/sensor-community/`.
- **Sensor_Live_Parser**: The parser of the Sensor.Community live API response.
- **WSPR_Archive_Parser**: The parser of the reduced WSPR shape in `fixtures/wspr/`.
- **WSPR_Live_Parser**: The parser of the rows returned by the WSPR SQL endpoint.
- **Energy_Charts_Adapter**: The `energy-charts` Adapter. It has one parser for `public_power` and one for `frequency`.
- **REE_Adapter**: The `ree` Adapter.
- **REE_Witness**: A Level_Witness extended with `certainty` (the constant `"official"`) and `lastUpdate` (the source's date of last update).
- **Location**: The `location` id of a Sensor.Community sensor. Several sensors in one box share a Location. The Location is the device.
- **Receiver**: One WSPR receiving station. The Receiver is the device.
- **Call_Sign**: The receiving call sign of a WSPR row, as the source publishes it. It is a public station identifier, transmitted by the operator, and it is the only stable key of a Receiver.
- **WSPR_Result_Object**: The JSON object returned by the WSPR SQL endpoint, with `meta`, `data`, `rows` and `statistics` as described in the facts above.
- **HTTP_Status**: The numeric HTTP status of the response that carried a payload, given to an Adapter as part of its context when the caller knows it.
- **Device_Id_Of_Receiver**: The Call_Sign of a Receiver after trimming and conversion to upper case. It is the `deviceId` of that Receiver in every payload.
- **Region_Zone**: A Zone made of an upper-case two-letter country code, a hyphen and one to three upper-case letters or digits, for example `ES-IB` or `ES-CN`. It is the source's own region code.
- **Zone_Of_Device**: The `region` of a device when the source gives a valid one, otherwise its `country`.
- **Level_Point**: One value of a level series with its own time. A series is valid when its times are strictly increasing.
- **Fixture_Folders**: `fixtures/sensor-community`, `fixtures/wspr`, `fixtures/energy-charts` and `fixtures/ree`.
- **Reference_File**: `reference/iberia-witnesses.json`.
- **Adapters_Package**: The workspace package `packages/adapters`.

## Requirements

### Requirement 1: Heartbeat witness shape

**User Story:** As an engine developer, I want devices that only report while alive in their own shape, so that silence is worked out from reports and never taken from an invented "down" event.

#### Acceptance Criteria

1. THE Adapters_Package SHALL export the TypeScript types Heartbeat_Witness and Heartbeat_Report.
2. THE Heartbeat_Witness SHALL hold a `kind` equal to `"heartbeat"`, a `devices` list of Device_Record and a `reports` list of Heartbeat_Report.
3. THE Heartbeat_Adapter SHALL return no Device_Event of any kind, so that the engine alone decides when a device is silent.
4. THE Heartbeat_Adapter SHALL set `network` to null and `isAnchor` to false on every Device_Record.
5. THE Heartbeat_Adapter SHALL return `devices` sorted by `deviceId` in ascending code-unit order, with each `deviceId` appearing once.
6. THE Heartbeat_Adapter SHALL return `reports` sorted by `t` ascending, then by `deviceId` ascending, so that the output does not depend on the order of the input.
7. THE Heartbeat_Adapter SHALL include in `devices` every device of the archive, including a device that has no report, because the engine counts the devices of a zone from `devices`.
8. THE Heartbeat_Adapter SHALL express every `t` as UTC epoch seconds in a finite number.
9. WHERE a Heartbeat_Witness is produced, THE Adapter SHALL return it inside the same Adapter_Result envelope as the other witnesses, with a Skip_Report.

### Requirement 2: Rules inherited from the witness-adapters spec

**User Story:** As a maintainer, I want the four new adapters to obey the same rules as the first three, so that one collector can run all seven.

#### Acceptance Criteria

1. THE Adapter of each of the four witnesses SHALL be a pure function that takes the parsed JSON value (or the text of the payload) and its context as arguments.
2. THE Adapters_Package SHALL contain no network call, no file system access, no `Date.now()` and no `node:` import in adapter source for any of the four witnesses.
3. THE Adapter SHALL validate external input with hand-written type guards and SHALL use no schema library.
4. THE Adapter SHALL return an Adapter_Result for every input and SHALL throw no exception.
5. IF an Adapter receives text that does not parse as JSON, including text cut before its structure is complete, THEN THE Adapter SHALL return an Adapter_Error with code `malformed`.
6. IF an Adapter receives a payload that parses and whose top-level shape differs from the expected shape of its parser, THEN THE Adapter SHALL return an Adapter_Error with code `unexpected_shape`.
7. IF the HTTP_Status given to an Adapter is not in the range 200 to 299, THEN THE Adapter SHALL return an Adapter_Error with code `source_error` without reading the body, and the message SHALL hold the status number and no text of the body.
8. IF an Adapter returns an Adapter_Error, THEN THE Adapter SHALL return no device, no report and no series in that result.
9. THE Skip_Report of every successful Adapter_Result SHALL satisfy `read = kept + skipped`, and each skipped record SHALL be counted under one named reason.
10. WHEN a single record inside an otherwise valid payload has a missing or wrongly typed field, THE Adapter SHALL skip that record and SHALL count it under a named reason.
11. WHEN the same input is given twice, THE Adapter SHALL return deeply equal results.
12. THE Adapters_Package SHALL keep one folder per witness, and each folder SHALL hold its parsers, its guards and its Contract_Test.
13. WHERE a witness has more than one parser, THE folder of that witness SHALL hold all of its parsers.
14. THE Adapter SHALL assume no shape of an error body from any source, and SHALL treat a 2xx payload that does not match the expected shape of its parser as `unexpected_shape`.
15. THE Adapter SHALL keep a source that cannot be read (any Adapter_Error) distinct from devices that went quiet, and SHALL keep the code `source_error` distinct from the code `unexpected_shape`.
16. WHERE no HTTP_Status is given, THE Adapter SHALL examine the payload only and SHALL return no `source_error`.
17. THE context of an Adapter SHALL hold an optional `httpStatus` field, and the live spec SHALL pass `httpStatus` on every call that follows a network response.

### Requirement 3: Zones, including sub-country zones

**User Story:** As an analyst, I want the Balearic and Canary Islands to be zones of their own, so that they serve as the control of the Iberian event.

#### Acceptance Criteria

1. THE Adapters_Package SHALL accept as a Zone either an ISO 3166-1 alpha-2 country code or a Region_Zone, in upper case.
2. THE Heartbeat_Adapter SHALL set the zone of each device to the Zone_Of_Device.
3. WHEN a device has a `region` that matches the Region_Zone form, THE Heartbeat_Adapter SHALL assign the device to that Region_Zone only and SHALL not also count it in its country, so that the count of `ES` leaves out the islands.
4. WHEN a device has a `region` that is null or absent and a valid `country`, THE Heartbeat_Adapter SHALL assign the device to its country, upper-cased.
5. IF a device has a `region` that is present and does not match the Region_Zone form, THEN THE Heartbeat_Adapter SHALL skip the record under the reason `bad_zone`.
6. IF a device has neither a valid `region` nor a valid `country`, THEN THE Heartbeat_Adapter SHALL skip the record under the reason `no_zone`.
7. WHEN the Sensor_Archive_Parser reads `fixtures/sensor-community/iberia/`, THE Sensor_Archive_Parser SHALL return devices in the zones `ES`, `ES-CN` and `ES-IB`.
8. THE Adapters_Package SHALL document in its Zone type that a Zone is a country code or a Region_Zone.

### Requirement 4: Sensor.Community archive parser

**User Story:** As an engine developer, I want citizen air sensors as a Heartbeat_Witness, so that the engine can see how many boxes of an area went quiet.

#### Acceptance Criteria

1. WHEN a valid reduced sensors list and a valid reduced reports list are given, THE Sensor_Archive_Parser SHALL return one Device_Record for each distinct `location`, with `deviceId` equal to the `location` written as a decimal string.
2. THE Sensor_Archive_Parser SHALL set the `lat` and `lon` of a Device_Record to the values of the sensors of that Location, unaltered, or to null when the source gives none.
3. WHEN a report names a `sensor_id` that is in the sensors list, THE Sensor_Archive_Parser SHALL return one Heartbeat_Report with `t` equal to `timestamp` and `deviceId` equal to the Location of that sensor.
4. WHEN several sensors of one Location report, THE Sensor_Archive_Parser SHALL return one Heartbeat_Report for each report row and SHALL leave the counting of distinct devices to the engine.
5. THE Sensor_Archive_Parser SHALL process the sensors in ascending `sensor_id` order, so that the zone of a Location is the Zone_Of_Device of its sensor with the lowest `sensor_id`.
6. IF a sensor has a Zone_Of_Device that differs from the zone already given to its Location, THEN THE Sensor_Archive_Parser SHALL skip that sensor under the reason `zone_conflict`.
7. IF a `sensor_id` appears twice in the sensors list, THEN THE Sensor_Archive_Parser SHALL keep the first occurrence and SHALL count the other under the reason `duplicate_sensor`.
8. IF a sensor record has a `sensor_id` or `location` that is missing or not an integer, or has a coordinate of the wrong type, THEN THE Sensor_Archive_Parser SHALL skip that record under the reason `bad_sensor`.
9. IF a report names a `sensor_id` that is not among the kept sensors, THEN THE Sensor_Archive_Parser SHALL skip that report under the reason `unknown_sensor`.
10. IF a report has a `timestamp` that is missing, not a finite number or not an integer, or a `sensor_id` that is missing or not an integer, THEN THE Sensor_Archive_Parser SHALL skip that report under the reason `bad_report`.
11. THE Sensor_Archive_Parser SHALL count both inputs, sensors and reports, in one Skip_Report, so that `read` equals the number of sensor records plus the number of report records.
12. THE Sensor_Archive_Parser SHALL ignore `sensor_type` and every measured value, because only the fact of reporting is used.

### Requirement 5: Sensor.Community live parser

**User Story:** As an engine developer, I want the live Sensor.Community response in the same shape as the archive, so that the live collector and the replays feed the engine in the same way.

#### Acceptance Criteria

1. WHEN a valid live response is given, THE Sensor_Live_Parser SHALL read each reading as one Heartbeat_Report with `t` equal to the reading `timestamp` read as UTC and converted to epoch seconds, and with `deviceId` equal to the `location.id` written as a decimal string.
2. WHEN a reading names a Location that has no Device_Record yet, THE Sensor_Live_Parser SHALL add a Device_Record whose zone is the upper-cased `location.country`.
3. THE Sensor_Live_Parser SHALL round `latitude` and `longitude` of each Location to one decimal before it stores them, so that no coordinate finer than about 11 km enters the output.
4. THE Sensor_Live_Parser SHALL produce zones that are countries only, because the live response carries no region code.
5. IF a reading has a missing or wrongly typed `location.id`, `location.country` or `timestamp`, or a `timestamp` that is not a valid UTC date-time, THEN THE Sensor_Live_Parser SHALL skip that reading under the reason `bad_reading`.
6. IF a reading names a Location whose country differs from the country already given to that Location, THEN THE Sensor_Live_Parser SHALL skip that reading under the reason `zone_conflict`.
7. IF the live response is not a list of readings, THEN THE Sensor_Live_Parser SHALL return an Adapter_Error with code `unexpected_shape`.
8. THE Sensor_Live_Parser SHALL not copy `sensordatavalues`, sensor types or any other field into its output.
9. THE Sensor_Live_Parser SHALL count each reading as one read record in its Skip_Report.

### Requirement 6: WSPR archive parser

**User Story:** As an engine developer, I want amateur radio receivers as a Heartbeat_Witness, so that the engine can compare radio silence with the other witnesses.

#### Acceptance Criteria

1. WHEN a valid reduced receivers list and a valid reduced reports list are given, THE WSPR_Archive_Parser SHALL return one Device_Record for each receiver, with `deviceId` equal to the Device_Id_Of_Receiver of `rx` and the zone equal to the Zone_Of_Device.
2. THE WSPR_Archive_Parser SHALL set `lat` and `lon` of a Device_Record to the centre of the four-character locator `loc`, and to null when `loc` is absent.
3. THE WSPR_Archive_Parser SHALL return one Heartbeat_Report for each report row whose `rx` has the Device_Id_Of_Receiver of a kept receiver, with `deviceId` equal to that Device_Id_Of_Receiver and `t` equal to `timestamp`.
4. IF a receiver record has an `rx` that is missing, not a string or empty after trimming, or a `loc` that is present and is not a four-character locator, THEN THE WSPR_Archive_Parser SHALL skip that record under the reason `bad_receiver`.
5. IF two receiver records have the same Device_Id_Of_Receiver, THEN THE WSPR_Archive_Parser SHALL keep the first occurrence and SHALL count the other under the reason `duplicate_device`.
6. IF a report row has an `rx` whose Device_Id_Of_Receiver is not among the kept receivers, THEN THE WSPR_Archive_Parser SHALL skip that row under the reason `unknown_receiver`.
7. IF a report row has a `timestamp` that is missing or not a finite number, or a `spots` value that is present and is not a positive number, THEN THE WSPR_Archive_Parser SHALL skip that row under the reason `bad_report`.
8. THE WSPR_Archive_Parser SHALL count both inputs, receivers and reports, in one Skip_Report, so that `read` equals the number of receiver records plus the number of report records.
9. THE WSPR_Archive_Parser SHALL not drop the second reading of a receiver in one slot or in one hour, because the top-of-hour dip is a matter for the engine.

### Requirement 7: WSPR live parser and receiver identity

**User Story:** As an engine developer, I want each WSPR receiver to keep the same device id in every payload, so that the heartbeat statistic can follow a receiver from one request to the next.

#### Acceptance Criteria

1. WHEN a valid WSPR_Result_Object and a Zone are given, THE WSPR_Live_Parser SHALL return one Device_Record for each distinct Device_Id_Of_Receiver and one Heartbeat_Report for each distinct pair of `t` and Device_Id_Of_Receiver, with `t` equal to the time in UTC epoch seconds.
2. THE WSPR_Live_Parser SHALL find each column it needs by its `name` in `meta` and SHALL not read any column by its position.
3. THE WSPR_Live_Parser SHALL need the columns `t`, `rx_sign`, `loc` and `n`, and SHALL ignore every other column found in `meta`, including `lat` and `lon`.
4. IF a needed column is missing from `meta`, THEN THE WSPR_Live_Parser SHALL return an Adapter_Error with code `unexpected_shape`.
5. THE WSPR_Live_Parser SHALL read each row of `data` as an array whose items follow the order of `meta`.
6. THE WSPR_Live_Parser SHALL set the `deviceId` of each device and each report to the Device_Id_Of_Receiver, so that the same Call_Sign, after trimming and conversion to upper case, gives the same `deviceId` in every payload.
7. THE WSPR_Live_Parser SHALL set the zone of every device to the Zone argument, because the rows carry no country.
8. THE WSPR_Live_Parser SHALL derive `lat` and `lon` of a device from the first four characters of the value of `loc`, taking the centre of that locator, and SHALL set them to null when those four characters are not a valid locator.
9. THE WSPR_Live_Parser SHALL request and read no latitude or longitude column of the source, so that no position finer than a four-character locator enters the engine.
10. THE WSPR_Live_Parser SHALL not copy any other column of `data`, nor `rows` or `statistics`, into its output, and SHALL add nothing about the operator: no name, no licence record and no lookup of any kind.
11. IF a row is not an array, or has an `rx_sign` value that is missing, not a string or empty after trimming, or has a `t` value that is not a finite JSON number, or has an `n` value that is neither a finite JSON number nor a string of decimal digits, THEN THE WSPR_Live_Parser SHALL skip that row under the reason `bad_row`.
12. IF the payload is not an object whose `meta` and `data` are arrays, THEN THE WSPR_Live_Parser SHALL return an Adapter_Error with code `unexpected_shape`.
13. THE WSPR_Live_Parser SHALL accept `n` as a JSON number or as a string of decimal digits, and SHALL accept `t` only as a JSON number, so that a date-time string in `t` is skipped under the reason `bad_row`.

### Requirement 8: energy-charts adapter

**User Story:** As an engine developer, I want each production type and the grid frequency as a level series, so that the engine can see generation fall at the moment the lights go out.

#### Acceptance Criteria

1. WHEN a valid `public_power` response and a Zone are given, THE Energy_Charts_Adapter SHALL return one Level_Series for each entry of `production_types`, with `signal` equal to its `name` and with one Level_Point for each value of `unix_seconds`, whose time is that value and whose value is the `data` item at the same position.
2. WHEN a valid `frequency` response and a Zone are given, THE Energy_Charts_Adapter SHALL return one Level_Series with `signal` equal to `frequency`, built from `unix_seconds` and `data` in the same way.
3. WHERE consecutive times of `unix_seconds` differ by one constant positive step, THE Energy_Charts_Adapter SHALL return the series as a regular series, and otherwise as an irregular series, both with the same times and values.
4. THE Energy_Charts_Adapter SHALL keep each null of `data` as null and SHALL not replace it with zero.
5. THE Energy_Charts_Adapter SHALL return, for each series, as many points as the source series has.
6. IF `unix_seconds` is not a list of at least one integer in strictly increasing order, THEN THE Energy_Charts_Adapter SHALL return an Adapter_Error with code `unexpected_shape`, including when a time is repeated or goes backwards.
7. IF an entry of `production_types` has a `name` that is not a non-empty string, or a `data` that is not a list of the same length as `unix_seconds` holding only finite numbers and nulls, THEN THE Energy_Charts_Adapter SHALL skip that entry under the reason `bad_series`.
8. WHEN two entries of `production_types` have the same `name`, THE Energy_Charts_Adapter SHALL return both and SHALL keep their input order.
9. THE Energy_Charts_Adapter SHALL count each entry of `production_types` as one read record, and the `frequency` series as one read record.
10. THE Energy_Charts_Adapter SHALL not copy `deprecated` or any other field of the response into its output.
11. THE Energy_Charts_Adapter SHALL set the zone of every series to the Zone argument, and SHALL not set `frequency` to a different zone than `public_power` unless the caller gives a different Zone.

### Requirement 9: Red Eléctrica adapter

**User Story:** As an analyst, I want the operator's own demand curve with its date of last update, so that the observatory can cite an official source with the credit line the terms require.

#### Acceptance Criteria

1. WHEN a valid demand response and a Zone are given, THE REE_Adapter SHALL return an REE_Witness with one irregular series for each of the signals `real`, `forecast` and `scheduled`, each with one Level_Point for each kept row, whose time is the `timestamp` of the row.
2. THE REE_Adapter SHALL set `certainty` of the REE_Witness to `"official"`.
3. THE REE_Adapter SHALL set `lastUpdate` of the REE_Witness to the `lastUpdate` string of the source, unaltered, so that the date of last update travels with the result.
4. THE REE_Adapter SHALL keep the `real`, `forecast` and `scheduled` values exactly as published and SHALL not rescale, round or relabel them.
5. THE REE_Adapter SHALL keep a value that is null or absent in a row as null in that series and SHALL not replace it with zero.
6. THE REE_Adapter SHALL keep the rows in the order in which they arrive and SHALL build no regular grid, so that a missing row is not given a null of its own.
7. IF the `timestamp` values of the kept rows are not in strictly increasing order, THEN THE REE_Adapter SHALL return an Adapter_Error with code `unexpected_shape`, including when a timestamp is repeated or goes backwards.
8. IF a row has a `timestamp` that is missing or not an integer, or a `real`, `forecast` or `scheduled` that is present and is neither a finite number nor null, THEN THE REE_Adapter SHALL skip that row under the reason `bad_row`.
9. IF `lastUpdate` is missing or not a string that parses as an ISO 8601 date-time with an offset, THEN THE REE_Adapter SHALL return an Adapter_Error with code `unexpected_shape`, because the credit line cannot be completed without it.
10. IF the payload is not an object whose `values` is a list, THEN THE REE_Adapter SHALL return an Adapter_Error with code `unexpected_shape`.
11. THE REE_Adapter SHALL count each row as one read record.
12. THE Adapters_Package SHALL provide a pure function that, given the REE Registry_Entry and an REE_Witness, returns the Credit_Line with `<date>` replaced by the date of last update of that result.
13. THE REE_Adapter SHALL not copy `source`, `indicator` or `unit` into the series, and SHALL not emit any logo or brand image.
14. THE Adapters_Package SHALL hold a parser for the fixture shape only, and SHALL hold no parser for the live `apidatos.ree.es` response.

### Requirement 10: Witness registry entries

**User Story:** As an engine developer, I want one registry entry for each new adapter, so that fusion, staleness and storage rules for them are read from data.

#### Acceptance Criteria

1. THE Witness_Registry SHALL hold exactly one new Registry_Entry for each of `sensor-community`, `wspr`, `energy-charts` and `ree`, and SHALL keep the three existing entries unchanged.
2. THE Registry_Entry of `sensor-community` and of `wspr` SHALL have `kind` equal to `"heartbeat"`, and each SHALL list one Signal_Entry whose `signal` equals the Adapter id.
3. THE Registry_Entry of `energy-charts` and of `ree` SHALL have `kind` equal to `"level"`.
4. THE Witness_Registry SHALL assign the Family `citizen-sensors` to `sensor-community`, the Family `radio` to `wspr`, and the Family `grid` to every signal of `energy-charts` and `ree`.
5. THE Registry_Entry of `energy-charts` SHALL list as its own Signal_Entry each production type name that occurs in `fixtures/energy-charts/iberia/public_power.es.json`, and the signal `frequency`.
6. THE Registry_Entry of `ree` SHALL list the signals `real`, `forecast` and `scheduled`.
7. THE Witness_Registry SHALL hold these Credit_Lines exactly as written in `docs/SOURCES.md`: "Data: Sensor.Community (DbCL 1.0 / ODbL)", "Data: wspr.live, from WSPRnet reports", "Data: energy-charts.info" and "Source: Red Eléctrica de España. Last updated <date>".
8. THE Witness_Registry SHALL set `storable` to true for all four entries.
9. THE Witness_Registry SHALL set `maxAgeSeconds` to a positive integer for all four entries, and the design SHALL justify each value from how often the source publishes.
10. WHEN a lookup names a signal of `energy-charts` that has no Signal_Entry, THE Witness_Registry SHALL return an absent result and SHALL assign no default Family.
11. THE Witness_Registry SHALL keep the Families `citizen-sensors`, `radio` and `grid` distinct from every Family of the existing entries.

### Requirement 11: Contract tests against fixtures

**User Story:** As a maintainer, I want each parser tested against the recorded payloads, so that a change cannot silently break a real payload.

#### Acceptance Criteria

1. THE Contract_Test of `sensor-community` SHALL run the Sensor_Archive_Parser on `sensors.json.gz` and `reports.json.gz` of every event folder in `fixtures/sensor-community/`.
2. THE Contract_Test of `wspr` SHALL run the WSPR_Archive_Parser on `receivers.json.gz` and `reports.json.gz` of every event folder in `fixtures/wspr/`.
3. THE Contract_Test of `energy-charts` SHALL run the Energy_Charts_Adapter on every `public_power.<cc>.json` and `frequency.json` in `fixtures/energy-charts/`.
4. THE Contract_Test of `ree` SHALL run the REE_Adapter on every `demand.json` in `fixtures/ree/`.
5. THE Contract_Test SHALL read gzip files with `node:zlib`, SHALL pass parsed JSON to the Adapter and SHALL make no network request.
6. THE Contract_Test SHALL check, for every fixture file, that the Adapter_Result is a success, that every Zone is a country code or a Region_Zone, that every time value is a finite number and that the Skip_Report satisfies `read = kept + skipped`.
7. THE Contract_Test of the Heartbeat_Adapters SHALL check that the output holds no Device_Event, that every report belongs to a listed device and that every device has a zone.
8. THE Contract_Test of `sensor-community` SHALL check, for every zone listed under `sensorCommunity.zones` in the Reference_File, that the number of devices in that zone equals `devices` in the Reference_File.
9. THE Contract_Test of `wspr` SHALL check, for every zone listed under `wspr.zones` in the Reference_File, that the number of devices in that zone equals `devices` in the Reference_File.
10. THE Contract_Test of `energy-charts` SHALL check that the number of nulls in each output series equals the number of nulls in the matching input series, and that a Level_Series named `Load` has at least one null value.
11. THE Contract_Test of `ree` SHALL check that `lastUpdate` of the result equals `redElectrica.lastUpdate` in the Reference_File, that `certainty` is `"official"`, and that the Credit_Line function returns a line that holds that date and no `<date>` placeholder.
12. THE Contract_Test SHALL read the numbers it checks from the Reference_File and the fixtures, and SHALL not hold them as literals, except the fixture facts of criterion 18.
13. THE Contract_Test SHALL include, for each of the six parsers (Sensor_Archive_Parser, Sensor_Live_Parser, WSPR_Archive_Parser, WSPR_Live_Parser, Energy_Charts_Adapter, REE_Adapter), an example of a payload cut before its end (`malformed`), a payload that is not JSON (`malformed`) and a payload with an unexpected shape (`unexpected_shape`), and SHALL check the Adapter_Error code.
14. THE Contract_Test SHALL include, for each of the six parsers, an example with an HTTP_Status outside 200 to 299 and a body of any content, and SHALL check the Adapter_Error code `source_error` and that the message holds no text of the body.
15. THE Contract_Test SHALL include at least one example for each skip reason named in Requirements 3 to 9, and SHALL check the count in the Skip_Report.
16. THE Contract_Test of the Sensor_Live_Parser and the WSPR_Live_Parser SHALL use small payloads written inside the test, because no recorded live payload exists in `fixtures/`.
17. WHERE a Fixture_Folder has no event folder, THE Contract_Test SHALL fail with a message that names the folder, because these fixtures are committed and are never skipped.
18. THE Contract_Test of `energy-charts` and `ree` SHALL check these facts of the recorded fixtures: each series of `public_power.es.json` has 97 points 900 seconds apart, the `frequency` series has 241 points one second apart, and the REE `demand.json` has 61 rows 300 seconds apart, each with a real value.
19. THE Contract_Test SHALL include, for the Energy_Charts_Adapter and the REE_Adapter, an example with a repeated time and an example with a time that goes backwards, and SHALL check the Adapter_Error code `unexpected_shape`.
20. THE Contract_Test of the WSPR_Live_Parser SHALL include a payload whose `meta` lists the columns in an order different from the recorded one and SHALL check that the output is the same, and SHALL include a payload that lacks a needed column and SHALL check the code `unexpected_shape`.
21. THE Contract_Test of the WSPR_Live_Parser SHALL include a payload with extra columns, including `lat` and `lon`, and SHALL check that the output is the same as for the same payload without them.
22. THE Contract_Test of the WSPR_Live_Parser SHALL include a row whose `t` is a date-time string and SHALL check the reason `bad_row`, and SHALL include rows whose `n` is a number and a string of digits and SHALL check that both are kept.
23. THE Contract_Test of `wspr` SHALL check that every `deviceId` of the WSPR_Archive_Parser output on the fixtures equals the `rx` of the fixture, and that the WSPR_Live_Parser gives a receiver the same `deviceId` as the WSPR_Archive_Parser when both read the same call sign in different letter case and with surrounding spaces.
24. THE Contract_Test of `wspr` SHALL check that no locator in the output is longer than four characters.

### Requirement 12: Property tests

**User Story:** As a maintainer, I want properties checked over generated inputs, so that edge cases are found before users find them.

#### Acceptance Criteria

1. FOR ALL generated report lists, THE Heartbeat_Adapter SHALL return an equal Adapter_Result for any permutation of those reports (confluence property).
2. FOR ALL generated inputs, every Heartbeat_Report in the output SHALL name a `deviceId` that is in `devices`, and every device in `devices` SHALL have a non-empty zone that is a country code or a Region_Zone (invariant property).
3. FOR ALL generated level payloads of the Energy_Charts_Adapter and the REE_Adapter, each output series SHALL have as many points as the matching input series, with the same times in the same order, and a null at a position of the input SHALL give a null at the same position of the output (invariant property).
4. FOR ALL valid payloads of each of the six parsers and for every prefix of the payload text, THE parser SHALL return an Adapter_Result and throw no exception (robustness property).
5. FOR ALL generated payloads, THE Skip_Report SHALL satisfy `read = kept + skipped` (invariant property).
6. FOR ALL generated rows of both WSPR parsers, two call signs that are equal after trimming and conversion to upper case SHALL get the same `deviceId`, and two call signs that differ after trimming and conversion to upper case SHALL get different `deviceId` values (metamorphic property).
7. FOR ALL pairs of generated WSPR payloads that share a receiver, THE WSPR_Live_Parser and THE WSPR_Archive_Parser SHALL give that receiver the same `deviceId` in both results (invariant property).
8. FOR ALL generated rows of both WSPR parsers, no locator in the output SHALL be longer than four characters (invariant property).
9. THE Property_Tests SHALL sit next to the code in files named `*.property.test.ts` and SHALL use fast-check.
10. THE task list SHALL give each of the properties in criteria 1 to 4 and 6 to 8 its own optional task.
11. THE Adapters_Package SHALL extend the parser table of `robustness.property.test.ts` with the six parsers of this feature, and that extension is inside the change boundary of Requirement 14.

### Requirement 13: Privacy and licence handling in adapter output

**User Story:** As a project owner, I want the adapters to respect the privacy and data rules, so that no volunteer's position is exposed and no restricted payload leaves the engine.

#### Acceptance Criteria

1. THE Heartbeat_Adapter SHALL output `deviceId` for counting and following a device, and no consumer of the output SHALL show a `deviceId` to a user, except the `deviceId` of a WSPR Receiver, which is its Call_Sign and which a consumer MAY show next to the Credit_Line of `wspr`.
2. THE Sensor_Live_Parser SHALL round coordinates to one decimal, and THE Sensor_Archive_Parser SHALL not make a coordinate more precise than the source gives it.
3. THE WSPR_Archive_Parser and THE WSPR_Live_Parser SHALL give a device no position finer than a four-character locator, and SHALL return no locator longer than four characters.
4. THE WSPR_Archive_Parser and THE WSPR_Live_Parser SHALL add nothing about the operator of a Receiver to their output: no name, no licence record and no lookup of any kind.
5. THE Adapters_Package SHALL carry no secret, token, email address or local path in its code or tests, and no source logo or third-party brand image.
6. WHEN an Adapter result is exposed together with its Registry_Entry, THE Witness_Registry SHALL provide the Credit_Line for that result, and for `ree` the Credit_Line SHALL be completed with the date of last update of that result.

### Requirement 14: Change boundary

**User Story:** As a maintainer, I want the new witnesses added without touching the old ones, so that the structure rule is shown to hold.

#### Acceptance Criteria

1. THE feature SHALL add, for each witness, one adapter folder under `packages/adapters/src/`, its Contract_Test and one Registry_Entry, and SHALL change no other adapter folder, test or fixture of `ripe-atlas`, `ioda` or `ripestat`.
2. THE feature SHALL limit changes to existing shared files to: adding the Heartbeat_Witness and Heartbeat_Report types and widening the witness type parameter of Adapter_Result to include them; adding `"heartbeat"` to the `kind` values and the four ids to the `id` values of Registry_Entry; extending the documentation of the Zone type; allowing the value of an irregular series point to be null, that is `IrregularPoint.value: number | null` (needed to keep a null of Red Eléctrica and energy-charts as null); adding the optional `httpStatus` field to the Adapter context; extending the parser table of `robustness.property.test.ts`; adding the exports of the new code to `index.ts`; and adding the four entries to the Witness_Registry.
3. IF any change to an existing type, test or file outside the list in criterion 2 is needed, THEN THE implementer SHALL stop and report the file and the reason before making the change.
4. WHEN the existing tests of `witness-adapters` run after this feature is added, THE existing tests SHALL pass unchanged, except the test in `packages/adapters/src/registry/witness-registry.test.ts` that asserts the exact set of Registry_Entry ids, which SHALL be changed to the seven ids, and the parser table of `robustness.property.test.ts`, which SHALL be extended; both SHALL be named in the final report.
5. THE feature SHALL leave `reference/`, `fixtures/` and `.kiro/steering/` unchanged.
6. THE feature SHALL add no new runtime dependency to `packages/adapters`.
