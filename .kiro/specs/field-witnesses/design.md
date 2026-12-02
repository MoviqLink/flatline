# Design Document

## Overview

This feature adds four adapters that have nothing to do with internet measurement — `sensor-community`, `wspr`, `energy-charts` and `ree` — alongside the three adapters the `witness-adapters` spec already built. Each new adapter is a pure function: parsed JSON (or payload text) and a context argument in, an `Adapter_Result` out, never throwing, never touching the network, the clock or the file system.

Two of the four (`sensor-community`, `wspr`) introduce the third common shape named in the requirements: `Heartbeat_Witness`. A heartbeat witness holds devices that only speak while they are alive. There is no "down" event to parse out of the source, because the source never publishes one — the engine decides a device is silent by comparing the time of its last report with its usual interval. The adapter's only job is to hand the engine a clean `devices` list and a clean `reports` list.

The other two (`energy-charts`, `ree`) are `Level_Witness` producers, reusing the shape `ioda` and `ripestat` already established, with one addition: an irregular series point's `value` may now be `null`, because Red Eléctrica and energy-charts both publish gaps that must stay gaps, not zeros.

Everything else is new: four adapter folders, their guards, their contract tests against `fixtures/sensor-community`, `fixtures/wspr`, `fixtures/energy-charts` and `fixtures/ree`, seven numbered properties (Properties 1 to 7, each with its own property test and optional task), and four `Registry_Entry` rows. Criterion 12.5 (the skip report satisfies `read = kept + skipped`) has no property of its own: it is checked inside the test of Property 4.

The one cross-cutting identity rule of this feature: the id of a WSPR receiver is its call sign, trimmed and upper-cased, in every payload. There is no alias, no per-payload mapping and no hashing, because the call sign is public, is the only stable key of a receiver, and `privacy.md` allows keeping it as the id. Per `structure.md` and Requirement 14, nothing in `ripe-atlas`, `ioda` or `ripestat` changes except the one assertion in `witness-registry.test.ts` that enumerates every registry id.

## Research notes

Inspected to ground this design, beyond what `requirements.md` already quotes from `docs/SOURCES.md`, `fixtures/README.md` and `reference/METHOD.md`:

- **`packages/adapters/src/types.ts`, `result.ts`, `index.ts`** — the exact current shape of `AdapterResult`, `SkipReport`/`createSkipCounter` (which already guarantees `read = kept + skipped` by construction, since `report()` sums `kept` plus the reasons map), and the barrel export list this feature extends.
- **`packages/adapters/src/registry/witness-registry.ts` and its test** — the registry is a plain array literal plus two lookup functions. The existing test (`witness-registry.test.ts`) asserts `REQUIRED_IDS = ["ripe-atlas", "ioda", "ripestat"]` as the *exact* set of ids (`[...ids].sort()).toEqual([...REQUIRED_IDS].sort())`), which is precisely the assertion Requirement 14.4 says must change to the seven ids — nothing else in that file needs to change.
- **`packages/adapters/src/ripestat/adapter.ts` and `types.ts`** — confirmed `IrregularPoint.value` is typed `number` today (not `number | null`), and the ripestat adapter actively *filters out* `-1`/`null` under the skip reason `no_value` rather than keeping them as `null` points. Widening the shared type to `number | null` is additive at the type level (every existing `number` value remains valid) and the ripestat adapter's own logic and tests make no assumption that `value` cannot be null — they only assert `Number.isFinite(p.value)` for the values ripestat itself produces, which continues to hold because ripestat keeps producing only finite numbers. Assessed in full under "Shared type change" below.
- **The fixture bytes themselves**, read directly (see "Fixture facts confirmed by inspection" below) rather than assumed from the requirements prose, to ground the `maxAgeSeconds` table and the parser designs in what the files actually contain.
- **wspr.live response shape (CONFIRMED on 2026-12-02).** The owner ran the query below against the live endpoint on 2026-12-02 (the date on the build machine), once for the last twenty minutes and once for 28 April 2025, and both worked. The recording stays outside the repository; the reduced fixtures in `fixtures/wspr/` are what the tests read. With `FORMAT JSONCompact` the response is an object with `meta`, `data`, `rows` and `statistics`, plus `rows_before_limit_at_least` when the query has a `LIMIT`. `meta` lists `{ name, type }` in this order: `t` (UInt32, epoch seconds because the query converts the time), `rx_sign` (LowCardinality(String)), `loc` (LowCardinality(String)) and `n` (UInt64). The query asks for four columns, so `lat` and `lon` are not in the response; the earlier six-column recording is superseded. Each `data` row is an array in the order of `meta`. `t` and `n` arrive as JSON numbers, `rx_sign` as a string, and `loc` as a string of four characters. A 64-bit integer such as `n` may in general arrive as a JSON number or as a string of digits, so the parser accepts both. Design consequences: the query names `FORMAT JSONCompact`; the parser finds columns by name and never by position; it ignores unknown top-level keys (`rows`, `statistics`, `rows_before_limit_at_least`) and unknown columns (a `lat` or `lon` column would still be ignored); it accepts `t` only as a JSON number (a date-time string is `bad_row`). With `FORMAT JSON` each row is an object, not an array. The parser treats a row that is an object as `bad_row` (the existing rule that a row which is not an array is skipped), not as `unexpected_shape`, because the envelope (`meta` and `data` arrays) is still valid; only a failing envelope is `unexpected_shape`. A payload whose rows are all objects therefore gives a success with every row skipped under `bad_row`, which the live spec can see in the skip report.
- **Reports are sparse.** A receiver reports only in the two-minute slots where it decodes a signal. In ten minutes of the 2025 window, three receivers reported in one slot and none in the other four. A receiver absent from a slot is therefore not necessarily silent. The adapter does not judge silence and does not fill gaps. It returns the reports it was given, and the engine judges silence per receiver against that receiver's own usual interval.
- **`docs/SOURCES.md` rules for wspr.live.** The terms row allows no commercial or profit-oriented use; the usage notes say to count distinct `rx_sign` per bin inside a bounding box, to group by `time, rx_sign` for two-minute slots, to keep the call sign trimmed and upper-case, and to add nothing about the operator. No request-rate or row limit is published for wspr.live, so none is invented; the query below is bounded by time and box and carries an explicit `LIMIT` as a courtesy. The live spec must keep it to one request per poll.

### Fixture facts confirmed by inspection

Each number below was read from the committed fixture files, not taken on faith from the requirements prose (the requirements prose and this inspection agree in every case):

- `fixtures/sensor-community/iberia/sensors.json.gz`: 69 sensor records, fields exactly `{sensor_id, sensor_type, location, lat, lon, country, region}`, `lat`/`lon` always numbers, `region` always `null` or a string matching the `Region_Zone` form. Zone counts: `ES` 26 locations, `ES-IB` 19, `ES-CN` 2 — matching `reference/iberia-witnesses.json` exactly. No location spans two zones; no duplicate `sensor_id`.
- `fixtures/sensor-community/iberia/reports.json.gz`: 9,678 rows, fields exactly `{sensor_id, timestamp}`, `timestamp` always an integer, range `2025-04-28T05:33:02Z`–`13:32:55Z`. Per-sensor report gaps: median 146 s, 90th percentile 181 s, 99th percentile 601 s, max 2,976 s — consistent with "about every 2.5 minutes" from `docs/SOURCES.md`, with a long tail during the outage.
- `fixtures/wspr/iberia/receivers.json.gz` (regenerated: `rx` now holds the call sign, for example `CT1ETL/1`; shape and counts unchanged): 16 rows, fields exactly `{rx, loc, country, region}`, every `rx` already trimmed and upper-case, every `loc` exactly 4 characters, every `region` is `null` (country-level only in this fixture). Zone counts: `PT` 3, `ES` 11, `FR` 2.
- `fixtures/wspr/iberia/reports.json.gz`: 1,135 rows, fields exactly `{rx, timestamp, spots}`, every `timestamp` a multiple of 120 (the two-minute slot), every `spots` a positive integer, no duplicate `(rx, timestamp)` pair. Per-receiver gaps: median 120 s (the slot itself), 90th percentile 480 s, 99th percentile 1,440 s, max 6,120 s (102 minutes, inside the outage).
- `fixtures/energy-charts/iberia/public_power.es.json`: top-level `{unix_seconds, production_types, deprecated}`, `deprecated: false`. 97 points, step a constant 900 s, span `2025-04-28T00:00:00Z`–`2025-04-29T00:00:00Z`. 19 `production_types` entries, each `{name, data}`, all names distinct. Three series (`Load`, `Residual load`, `Renewable share of load`) carry 55 nulls each out of 97 points; every other series is all numbers. `Load` is confirmed to have at least one null, as Requirement 11.10 (contract test) requires.
- `fixtures/energy-charts/iberia/frequency.json`: top-level `{unix_seconds, data, deprecated}`, 241 points 1 second apart, zero nulls.
- `fixtures/ree/iberia/demand.json`: top-level `{source, indicator, lastUpdate, unit, values}`, `lastUpdate: "2025-12-02T12:13:03.000+01:00"` (a string with a numeric UTC offset, matching Requirement 9.9's "ISO 8601 date-time with an offset"). 61 rows, 300 s apart, fields `{timestamp, forecast, scheduled, real}` all numbers, zero nulls in this particular fixture (so the "keep null as null" rule for `ree` is exercised only by the contract test's synthetic edge-case rows, per Requirement 11.19/Requirement 9.5, not by this fixture).

These counts (97/900, 241/1, 61/300) are exactly what Requirement 11.18 requires the `energy-charts`/`ree` contract test to check, read from the fixture files rather than hard-coded as separate literals where the Reference_File already states them.

## `maxAgeSeconds` per new registry entry

Following the same method the `witness-adapters` design used (Open point 1 there): `maxAgeSeconds` is a small multiple of how often the source publishes, generous enough that a single missed poll from the one-minute collector cron never marks a healthy witness stale, but tight enough that a real multi-cycle source outage is caught well inside the 20-minute sliding window `reference/METHOD.md` uses for peak detection.

| Registry id | Cadence evidence | `maxAgeSeconds` | Reasoning |
| --- | --- | --- | --- |
| `sensor-community` | `docs/SOURCES.md`: "one row about every 2.5 minutes" per sensor on the archive side; live API is polled, not pushed. Fixture gaps confirm this: median 146 s, 99th percentile 601 s even during the outage window. | `900` (15 min) | 15 minutes is roughly 6× the normal per-sensor interval and comfortably above the fixture's 99th-percentile gap (601 s) during a live event, so ordinary reporting jitter — including the jitter the event itself introduces in sensors that keep reporting — never reads as "stale source," while a citizen-sensor collector that stops answering for a quarter hour is caught before it silently looks like "all quiet." |
| `wspr` | `docs/SOURCES.md`: receivers report in two-minute slots; "counts dip at the top of every hour," a known regular dip, not an outage. Fixture gaps: median 120 s (one slot), 99th percentile 1,440 s (24 slots) during the event. | `900` (15 min) | 15 minutes covers more than six normal two-minute slots and sits above the hourly dip (which is at most a few slots wide), so the known top-of-hour artefact never triggers staleness, while a WSPR collector or the `wspr.live` endpoint being unreachable for 15 minutes is still caught promptly. Matching `sensor-community`'s value keeps the two heartbeat witnesses on the same staleness horizon, which is appropriate since both feed the same per-bin heartbeat statistic in the engine. |
| `energy-charts` (all signals, including `frequency`) | `docs/SOURCES.md`: generation/load series step every 15 min (900 s, confirmed in the fixture); frequency steps every 1 s (confirmed: 241 points, step 1). Terms: "default limit: 2 requests per minute," so the collector cannot poll faster than every 30 s regardless. | `1800` (30 min) | One `Registry_Entry` covers both signals of this adapter (Requirement 10.3 ties `maxAgeSeconds` to the entry, as the witness-adapters design already established for `ioda`). 30 minutes is double the slower of the two cadences that matter operationally — the 15-minute generation series, which is what actually drives the grid family's contribution to fusion — while remaining far above the fast 1 Hz `frequency` series' own natural refresh; frequency only has evidence worth keeping warm within a short window around a detected event, so pinning the whole entry's threshold to the slow series rather than the fast one is correct: a `frequency` point is only ever evaluated for freshness relative to recent fusion windows the engine already restricts internally, and the registry's `maxAgeSeconds` only needs to catch "the energy-charts API has stopped answering," not second-level drift. |
| `ree` | `docs/SOURCES.md`: demand published every 5 minutes (300 s, confirmed in the fixture: 61 rows, step 300). | `900` (15 min) | 15 minutes is 3× the 5-minute publication interval, generous against a missed collector cycle, while an operator feed silent for a quarter hour is a real, reportable gap — consistent with the 15-minute value already chosen for `ripe-atlas`'s own 1-minute-cadence signal in the `witness-adapters` design, scaled to REE's slower 5-minute cadence by the same ratio-to-cadence logic. |

All four values are positive integers, satisfying Requirement 10.9's "SHALL set `maxAgeSeconds` to a positive integer for all four entries."

## Shared type change: nullable irregular-series value

Requirement 14.2 permits exactly one shared-type change beyond adding the heartbeat types: "allowing the value of an irregular series point to be null." This section works out exactly what that touches.

**The change itself.** In `src/types.ts`:

```diff
 export interface IrregularPoint {
   t: number;
-  value: number;
+  value: number | null;
 }
```

**Effect on `AdapterResult<W>`'s type parameter.** None beyond the one line above — `IrregularPoint` is used by both `LevelWitness.series` (existing) and the new `REE_Witness` (an extension of `LevelWitness`, see Data Models), so widening it once serves both call sites. No other shared type references `IrregularPoint.value`.

**Effect on the existing `ripestat` adapter.** None, by inspection of `packages/adapters/src/ripestat/adapter.ts`: the adapter never constructs an `IrregularPoint` with a null `value` — it actively filters `-1` and `null` out under the skip reason `no_value` before ever pushing to `points[signal]` (see the `if (typeof value !== "number" || !Number.isFinite(value) || value === -1) { counter.skip("no_value"); continue; }` guard). A wider *type* places no new obligation on the adapter's own logic; TypeScript's structural typing accepts every `{t: number, value: number}` object the adapter already builds as a valid `{t: number, value: number | null}`, so the adapter compiles and behaves identically, unchanged.

**Effect on the existing `ripestat` tests.** None, by inspection of `adapter.test.ts` and `contract.test.ts` and `sorted-clean.property.test.ts`: every assertion on `p.value` checks `Number.isFinite(p.value)` or an exact numeric equality (`expect(p.map((x) => x.value)).toEqual([1, 2, 3])`) or `expect(p.value).not.toBeNull()`/`.not.toBe(-1)`. All of these continue to hold verbatim against a `ripestat` adapter that still never emits a null `value` — `Number.isFinite(null)` evaluates to `false`, so if that line's behavior ever did change this test would fail loudly rather than silently pass; no test needed an update and none was made.

**Effect on the type-checker elsewhere.** A grep across `apps/`, `scripts/` and the `mcp/` folder for `IrregularPoint`, `IrregularSeries`, `LevelWitness` and `AdapterResult` found no references outside `packages/adapters/src/` — the apps do not yet consume this package's types (the UI, worker and engine's own `Level_Witness` consumption are out of scope of this spec per its Introduction/Scope). There is therefore no second call site anywhere in the repository whose type-narrowing (e.g. a `switch` or exhaustiveness check on `value`) could break from the widening.

**Conclusion:** the widening is safe and self-contained. It touches one field of one shared interface, requires no change to `ripestat`'s adapter code or any of its three existing test files, and has no other consumer in the repository today. This matches Requirement 14.4's expectation that existing tests "pass unchanged" except the one named registry-id assertion.

**Approved shared changes (Requirement 14.2).** The owner approved three items, recorded here as decisions:

- `IrregularPoint.value: number | null`, assessed above.
- The extension of the parser table of `robustness.property.test.ts` with the six new parsers (Requirement 12.11).
- The optional `httpStatus` field of the adapter context. The live spec will always pass `httpStatus` on every call that follows a network response (Requirement 2.17). The design still treats the field as optional: when it is absent the adapter examines the payload only and returns no `source_error` (Requirement 2.16). The contract tests exercise both cases.

## Architecture

```mermaid
flowchart LR
    subgraph packages/adapters [packages/adapters, from witness-adapters]
        TYPES[types.ts: + Heartbeat_Witness, Heartbeat_Report,
                        IrregularPoint.value: number|null]
        RESULT[result.ts: unchanged]
        REG[registry/witness-registry.ts: + 4 entries]
    end
    subgraph newFolders [new in this feature]
        SC[sensor-community/]
        WS[wspr/]
        EC[energy-charts/]
        REE[ree/]
    end
    subgraph fixtures [fixtures/, read-only]
        FSC[sensor-community/iberia/*.json.gz]
        FWS[wspr/iberia/*.json.gz]
        FEC[energy-charts/iberia/*.json]
        FREE[ree/iberia/demand.json]
    end
    FSC --> SC
    FWS --> WS
    FEC --> EC
    FREE --> REE
    SC --> TYPES
    WS --> TYPES
    EC --> TYPES
    REE --> TYPES
    SC --> RESULT
    WS --> RESULT
    EC --> RESULT
    REE --> RESULT
    REG --> TYPES
    ENGINE[packages/engine, later spec] -. reads types + registry .-> TYPES
    ENGINE -. reads registry .-> REG
```

`ripe-atlas/`, `ioda/` and `ripestat/` are untouched and are omitted from the diagram for clarity; only the one `witness-registry.test.ts` assertion inside `registry/` changes, not the registry module itself (the module only gains four array entries).

## Module layout

```
packages/adapters/src/
  types.ts                        + Heartbeat_Witness, Heartbeat_Report;
                                   IrregularPoint.value widened to number | null
  index.ts                        + exports of the four new adapters' parsers and types
  registry/
    witness-registry.ts           + 4 entries appended to WITNESS_REGISTRY
    witness-registry.test.ts      REQUIRED_IDS widened to the 7 ids (Requirement 14.4)
  sensor-community/
    adapter.ts                    parseSensorArchive, parseSensorLive
    guards.ts
    adapter.test.ts                 contract test against fixtures/sensor-community/**
    adapter.property.test.ts        confluence (Property 1) + invariant (Property 2) cases
  wspr/
    adapter.ts                    parseWsprArchive, parseWsprLive
    guards.ts
    adapter.test.ts                 contract test against fixtures/wspr/**
    adapter.property.test.ts        confluence (Property 1) + invariant (Property 2) cases
    identity.property.test.ts       call sign identity (Property 5), receiver identity across
                                    payloads (Property 6) and locator length (Property 7)
  energy-charts/
    adapter.ts                    parsePublicPower, parseFrequency
    guards.ts
    adapter.test.ts                 contract test against fixtures/energy-charts/**
    series-shape.property.test.ts   length/order/null preservation (Property 3, shared with ree)
  ree/
    adapter.ts                    parseDemand, creditLineFor
    guards.ts
    adapter.test.ts                 contract test against fixtures/ree/**
                                     (shares Property 3's test target via energy-charts' file,
                                     see Testing Strategy)
  robustness.property.test.ts     EXTENDED to cover all six new parsers (Property 4, which also
                                  checks the skip-report invariant of criterion 12.5), not per-folder
```

`robustness.property.test.ts` already exists at the top level (covering `ripe-atlas`, `ioda`, `ripestat`); this feature extends its existing generator/parser table with the six new parsers (approved, Requirement 12.11 and 14.2) rather than duplicating it per folder, since Property 4 is one property over "each of the six parsers" and the existing file is already the single home for that property per the `witness-adapters` design. Every prefix that parses to a success is a free sample for `read = kept + skipped`, so criterion 12.5 is checked in the same test (no separate property). This is the one place code is added to a pre-existing *test* file; `robustness.property.test.ts` is a test, not an adapter, type or registry file, so the folders themselves stay untouched and only the cross-cutting property file grows its input list.

Each new folder otherwise holds everything the structure rule requires: its own parsers, its own guards, its own Contract_Test, matching `ripe-atlas/`, `ioda/` and `ripestat/`.

## Components and Interfaces

### Heartbeat types (`src/types.ts` addition)

```ts
export interface HeartbeatReport {
  /** UTC epoch seconds. */
  t: number;
  deviceId: string;
}

export interface HeartbeatWitness {
  kind: "heartbeat";
  devices: readonly DeviceRecord[];
  reports: readonly HeartbeatReport[];
}
```

`AdapterResult`'s witness type parameter widens from `DeviceWitness | LevelWitness` to `DeviceWitness | LevelWitness | HeartbeatWitness` (the one widening Requirement 14.2 names explicitly). `DeviceRecord` (existing) is reused unchanged: every `Heartbeat_Adapter` sets `network: null` and `isAnchor: false` on each record it builds (Requirement 1.4), values that type already accepts.

### `sensor-community` adapter (`src/sensor-community/adapter.ts`)

```ts
export function parseSensorArchive(
  sensorsInput: unknown,
  reportsInput: unknown,
): AdapterResult<HeartbeatWitness>;

export function parseSensorLive(input: unknown): AdapterResult<HeartbeatWitness>;
```

**`parseSensorArchive` (Requirement 4):**
- Validates both inputs' top-level shape (`sensorsInput` an array, `reportsInput` an array); either failing is `unexpected_shape`. Text that fails to parse on either input is `malformed` via the shared `readInput` helper.
- Processes sensor records in ascending `sensor_id` order (4.5) — the array is sorted by `sensor_id` before grouping, not assumed pre-sorted, so the "lowest `sensor_id` wins the zone" rule (4.5/4.6) holds regardless of input order (this also makes Property 1's confluence property true for the sensor list, mirrored for `reports` below).
- Groups kept sensors by `location` (written as a decimal string for `deviceId`, 4.1). The first sensor seen for a `Location` (lowest `sensor_id`, after sorting) fixes that Location's zone via `Zone_Of_Device` (region if it matches the `Region_Zone` form, else upper-cased country, per Requirement 3.2–3.4); `lat`/`lon` are taken from that same sensor, unaltered (4.2).
- A later sensor of the same Location whose own `Zone_Of_Device` differs is skipped under `zone_conflict` (4.6) — checked after the region/country validity checks below, so a sensor with a *bad* zone is `bad_zone`/`no_zone`, never `zone_conflict`.
- Per Requirement 3.5/3.6: a sensor whose `region` is present but does not match the `Region_Zone` form is skipped under `bad_zone`; a sensor with neither a valid `region` nor a valid `country` is skipped under `no_zone`.
- A repeated `sensor_id` keeps the first occurrence (lowest position after the ascending sort — ties on `sensor_id` cannot occur since `sensor_id` is the dedup key) and counts the rest under `duplicate_sensor` (4.7).
- A sensor record with a missing/non-integer `sensor_id` or `location`, or a wrongly typed coordinate, is `bad_sensor` (4.8) — checked first, before the zone or duplicate checks, since a structurally bad record cannot be meaningfully deduplicated or zoned.
- Each report whose `sensor_id` matches a kept sensor becomes one `HeartbeatReport` with `t = timestamp`, `deviceId` = that sensor's Location string (4.3); multiple sensors of the same Location each contribute their own report rows untouched — the adapter does not deduplicate within a Location, leaving that count to the engine (4.4).
- A report naming a `sensor_id` not among the kept sensors is `unknown_sensor` (4.9); a report with a missing/non-finite/non-integer `timestamp` or a missing/non-integer `sensor_id` is `bad_report` (4.10).
- One `SkipReport` covers both inputs together: `read` = sensor records + report records (4.11). `sensor_type` and every measured value are read by the guard only to check shape where needed and are never copied to output (4.12).
- Output `devices` is sorted by `deviceId` ascending and de-duplicated per Requirement 1.5; `reports` is sorted by `t` ascending then `deviceId` ascending per Requirement 1.6.

**`parseSensorLive` (Requirement 5):**
- Validates the top level is an array of readings; otherwise `unexpected_shape` (5.7).
- Each reading needs `location.id`, `location.country`, `timestamp` (a valid UTC date-time string, converted to epoch seconds) all present and well-typed; otherwise `bad_reading` (5.5).
- First sighting of a `location.id` creates a `DeviceRecord` whose zone is the upper-cased `location.country` (5.2, 5.4 — country-only, since the live payload carries no region); `lat`/`lon` are the reading's `location.latitude`/`longitude` rounded to one decimal (5.3). A later reading naming the same Location with a different country is `zone_conflict` (5.6).
- `sensordatavalues` and every other reading field are never read into the output (5.8). Each reading is one read record (5.9).

### `wspr` adapter (`src/wspr/adapter.ts`)

```ts
export function parseWsprArchive(
  receiversInput: unknown,
  reportsInput: unknown,
): AdapterResult<HeartbeatWitness>;

export function parseWsprLive(
  input: unknown,
  zone: Zone,
): AdapterResult<HeartbeatWitness>;
```

**`parseWsprArchive` (Requirement 6):**
- One `DeviceRecord` per kept receiver, `deviceId` = the Device_Id_Of_Receiver, that is `rx` trimmed and upper-cased (6.1; in the fixtures `rx` already is that, so `deviceId` equals `rx`), zone = `Zone_Of_Device` (same region/country rule as `sensor-community`, 6.1). `lat`/`lon` are the centre of the four-character `loc` (a fixed Maidenhead-locator-to-coordinate conversion, shared as a small pure helper with `parseWsprLive`'s `loc` handling), or `null` when `loc` is absent (6.2).
- A receiver whose `rx` is missing, not a string or empty after trimming, or whose `loc` is present but not a 4-character locator, is `bad_receiver` (6.4); a repeated Device_Id_Of_Receiver keeps the first occurrence and counts the rest under `duplicate_device` (6.5).
- Each report row whose `rx`, trimmed and upper-cased, equals the Device_Id_Of_Receiver of a kept receiver becomes one `HeartbeatReport` with `t = timestamp` and `deviceId` = that id (6.3); a report naming an unknown receiver is `unknown_receiver` (6.6); a report with a missing/non-finite `timestamp` or a present `spots` that is not a positive number is `bad_report` (6.7).
- One `SkipReport` across both inputs (6.8). No de-duplication of same-slot or same-hour reports — the top-of-hour dip and repeated readings are left to the engine untouched (6.9).

**`parseWsprLive` (Requirement 7: receiver identity and the live payload):**
- Validates that the payload is an object whose `meta` and `data` are arrays; otherwise `unexpected_shape` (7.12). Looks up the columns `t`, `rx_sign`, `loc` and `n` by `name` inside `meta`, never by position (7.2, 7.3); a missing needed column is `unexpected_shape` (7.4). Any other column, including `lat` and `lon`, is ignored and never copied (7.3, 7.10), and so is any other top-level key (`rows`, `statistics`, `rows_before_limit_at_least`).
- Each row of `data` is read as an array whose items follow the order of `meta` (7.5), which is why the query uses `FORMAT JSONCompact`. A row is `bad_row` (7.11) when it is not an array (a row that is an object, as `FORMAT JSON` produces, is `bad_row`, not `unexpected_shape`), when `rx_sign` is missing, not a string or empty after trimming, when `t` is not a finite JSON number (a date-time string in `t` is therefore `bad_row`, 7.13), or when `n` is neither a finite JSON number nor a string of decimal digits (a number and a digit string are both kept, 7.13). `n` is validated and then discarded; it is not needed in the output.
- The Device_Id_Of_Receiver is `rx_sign` trimmed and upper-cased. It is the `deviceId` of the device and of every report, so the same call sign gives the same id in every payload and in the archive parser (7.6). One `DeviceRecord` per distinct id and one `HeartbeatReport` per distinct `(t, id)` pair (7.1). Nothing is stored in a mapping that outlives the call; there is no alias.
- Every device's zone is the `zone` argument (7.7), since the rows carry no country. `lat`/`lon` come from the first four characters of `loc`, taking the centre of that locator, or `null` when those four characters are not a valid locator (7.8). A locator longer than four characters is cut to four before conversion, and no locator longer than four characters ever reaches the output (7.9, 13.3).
- No other column, nor `rows` or `statistics`, is copied into the output, and nothing about the operator is added: no name, no licence record, no lookup of any kind (7.10).

#### The live query (owned by this feature; run by the live spec)

The query is ours. It names exactly four output columns (`t`, `rx_sign`, `loc`, `n`) and asks for no latitude and no longitude (7.9). The receiver position enters the query only inside the `WHERE` filter for the bounding box, so a full-precision position never travels in the response. The query below is the text that was run against the live endpoint on 2026-12-02 (CONFIRMED, for the last twenty minutes and for 28 April 2025). The source column of the locator is `rx_loc`. `<from>`, `<to>` and the four bounds are values the live spec formats itself (UTC date-times in the form the endpoint accepts, decimal degrees); no free text is ever interpolated.

```sql
SELECT toUnixTimestamp(time) AS t, rx_sign, substring(rx_loc, 1, 4) AS loc, count() AS n
FROM wspr.rx
WHERE time >= '<from>' AND time < '<to>'
  AND rx_lat > <south> AND rx_lat < <north> AND rx_lon > <west> AND rx_lon < <east>
GROUP BY t, rx_sign, loc
ORDER BY t, rx_sign
FORMAT JSONCompact
```

`FORMAT JSONCompact` matters. With `FORMAT JSON` each row is an object keyed by column name, not an array, and the parser would skip every row under `bad_row`. The response is an object with `meta`, `data`, `rows` and `statistics`, plus `rows_before_limit_at_least` when a `LIMIT` is added. `meta` is `t` UInt32, `rx_sign` LowCardinality(String), `loc` LowCardinality(String), `n` UInt64. The parser ignores every top-level key it does not need.

Reports are sparse: a receiver reports only in the slots where it decodes a signal. In ten minutes of the 2025 window, three receivers reported in one slot and none in the other four. The adapter does not judge silence and does not fill gaps. The engine judges silence.

How this follows `docs/SOURCES.md`'s terms for wspr.live:

- It groups by `time, rx_sign`, the grouping the usage notes prescribe, inside a bounding box and a closed time window — "count distinct `rx_sign` per bin inside a bounding box" and "group by `time, rx_sign`."
- It reads the call sign as published and adds nothing about the operator; the parser trims and upper-cases it, matching "keep it trimmed and in upper case, and add nothing about the operator."
- It cuts the locator to four characters inside the query (`substring(rx_loc, 1, 4)`), so a finer position never leaves the source; the parser cuts again as a second guard (Requirement 13.3).
- `docs/SOURCES.md` publishes no request-rate or row limit for wspr.live, so none is assumed. The query bounds itself: one request per poll, and a window and a box fixed by the caller. The confirmed text has no `LIMIT`. If the live spec adds one as a courtesy, a response that reaches it means the window is too wide, and the live spec narrows the window instead of paging through the source.
- Use stays non-commercial, matching the terms ("No commercial or profit-oriented use"); the credit line `Data: wspr.live, from WSPRnet reports` travels with every result (Requirement 10.7).

The locator column and the live query are no longer open points: both were CONFIRMED on 2026-12-02 and nothing about the wspr.live query remains unknown. The parser depends on the response's `meta` names (`t`, `rx_sign`, `loc`, `n`), not on how the query produces them.

Reading every needed column by name rather than position is the parser's defence against drift in the live service: if it ever reorders columns or returns extra ones, the by-name lookup keeps working; only a renamed `t`, `rx_sign`, `loc` or `n` column forces a code change, and that surfaces at once as `unexpected_shape`, never as a silent miscount or a leaked column.

### `energy-charts` adapter (`src/energy-charts/adapter.ts`)

```ts
export function parsePublicPower(input: unknown, zone: Zone): AdapterResult<LevelWitness>;
export function parseFrequency(input: unknown, zone: Zone): AdapterResult<LevelWitness>;
```

- Both entry points share one internal helper that, given `unix_seconds` and one `data` array plus a `signal` name, builds either a regular `LevelSeries` (constant positive step between consecutive times, reusing the existing `LevelSeries` shape and the regular/irregular distinction `ioda`/`ripestat` already encode via `kind`) or an `IrregularSeries` built from the same `(t, value)` pairs when the step is not constant (8.3) — this reuses the existing shared types exactly, with no new series kind.
- `unix_seconds` must be a non-empty, strictly increasing list of integers; anything else (including a repeat or a step backwards) is `unexpected_shape` (8.6) — checked once, since both `parsePublicPower` and `parseFrequency` call the same validator on their own `unix_seconds` array.
- `parsePublicPower` builds one series per `production_types` entry, `signal` = that entry's `name` verbatim, keeping duplicate names and input order (8.1, 8.8); an entry whose `name` is not a non-empty string, or whose `data` is not a same-length list of finite numbers and nulls, is skipped under `bad_series` (8.7) — each entry (kept or skipped) is one read record (8.9). `deprecated` and every other top-level field are never read into output (8.10).
- `parseFrequency` builds exactly one series, `signal: "frequency"` (8.2), counted as one read record.
- Every null in the input `data` stays `null` in the matching output point — never replaced with zero (8.4) — and the output series has exactly as many points as the input series (8.5).
- Both functions take the same `Zone` argument and stamp every series they build with it; the two are never forced to disagree unless the caller passes different zones to each call (8.11) — this is a caller-level guarantee (each function independently stamps its own `zone` argument), not a cross-call check inside the adapter, since the two functions have no shared state.

### `ree` adapter (`src/ree/adapter.ts`)

```ts
export interface REEWitness extends LevelWitness {
  certainty: "official";
  lastUpdate: string;
}

export function parseDemand(input: unknown, zone: Zone): AdapterResult<REEWitness>;

export function creditLineFor(entry: RegistryEntry, witness: REEWitness): string;
```

- Validates the payload is an object whose `values` is an array; otherwise `unexpected_shape` (9.10). Validates `lastUpdate` is a string parsing as an ISO 8601 date-time with a numeric offset (confirmed achievable: the fixture's own `"2025-12-02T12:13:03.000+01:00"` parses this way); otherwise `unexpected_shape`, because "the credit line cannot be completed without it" (9.9).
- Each row needs an integer `timestamp`; `real`, `forecast` and `scheduled` are each either a finite number, `null`, or absent — treated as `null` in the output series either way (9.5, 9.8). A row whose `timestamp` is missing/non-integer, or whose `real`/`forecast`/`scheduled` is present but neither finite nor `null`, is `bad_row` (9.8); each row is one read record (9.11).
- Kept rows must have strictly increasing `timestamp`; a repeat or a step backwards is `unexpected_shape` (9.7) — same rule and same failure mode as `energy-charts`'s `unix_seconds` check, applied to a row-ordered list instead of a flat array, since REE rows are irregular by construction (no synthesized grid, 9.6).
- Builds exactly three `IrregularSeries` (`real`, `forecast`, `scheduled`), one `IrregularPoint` per kept row per signal, `value` possibly `null` — this is the one call site in the whole feature that actually constructs a null-valued `IrregularPoint`, which is why the shared type widening in the previous section exists (9.1, 9.4). Values are copied exactly as published: no rescaling, rounding or relabeling (9.4).
- `certainty` is always the literal `"official"` (9.2); `lastUpdate` is the source string, copied unaltered (9.3). `source`, `indicator` and `unit` are read only to validate shape where needed (none of them actually need validation beyond `values` and `lastUpdate`) and are never copied into the series (9.13); no logo or brand image is ever emitted (9.13).
- `creditLineFor` is a small pure function: given the `ree` `RegistryEntry` (whose `creditLine` holds the literal substring `<date>`) and a produced `REEWitness`, it returns `entry.creditLine.replace("<date>", witness.lastUpdate)` (9.12). It takes the entry and the witness as plain arguments and reads neither global state nor the registry module's internals beyond the one string field, so it works for any `RegistryEntry` whose credit line contains `<date>`, not only the literal constant in `witness-registry.ts`.
- `src/ree/` holds a parser for the fixture shape (`demand.json`) only; no parser for `apidatos.ree.es`'s `included[].attributes.values[]` shape exists here, per Requirement 9.14 and the Introduction's "live Red Eléctrica parser... belongs to the live spec."

### `guards.ts` per new adapter

Each new folder owns hand-written type guards in the same style as the three existing ones (`isRecord`, `isIodaResponse`-style predicates): `isSensorRecord`, `isSensorReport`, `isLiveReading` for `sensor-community`; `isReceiverRecord`, `isWsprReport`, `isWsprResultObject`, `isMetaColumn` for `wspr`; `isPublicPowerResponse`, `isProductionTypeEntry`, `isFrequencyResponse` for `energy-charts`; `isDemandResponse`, `isDemandRow` for `ree`. No schema/validation library is introduced (Requirement 2.3), matching the existing three adapters and `tech.md`'s pure-function constraint.

A small shared-but-local helper, the Maidenhead locator → `{lat, lon}` centre conversion, is used by both `wspr` entry points (archive `loc` and live `rx_loc`). It is defined once inside `src/wspr/` (e.g. `src/wspr/locator.ts`) and imported by both `adapter.ts` functions in that same folder — it is not a change to any file outside `wspr/`, so it does not count against the Requirement 14.2 change boundary.

### Witness_Registry additions (`src/registry/witness-registry.ts`)

```ts
export interface RegistryEntry {
  readonly id: "ripe-atlas" | "ioda" | "ripestat" | "sensor-community" | "wspr" | "energy-charts" | "ree";
  readonly kind: "device" | "level" | "heartbeat"; // "heartbeat" is the one new kind value
  readonly signals: readonly SignalEntry[];
  readonly creditLine: string;
  readonly maxAgeSeconds: number;
  readonly storable: boolean;
}
```

Four entries are appended to `WITNESS_REGISTRY` (order within the array is not meaningful, but appending — rather than reordering the existing three — keeps the diff minimal):

```ts
{
  id: "sensor-community",
  kind: "heartbeat",
  signals: [{ signal: "sensor-community", family: "citizen-sensors" }],
  creditLine: "Data: Sensor.Community (DbCL 1.0 / ODbL)",
  maxAgeSeconds: 900,
  storable: true,
},
{
  id: "wspr",
  kind: "heartbeat",
  signals: [{ signal: "wspr", family: "radio" }],
  creditLine: "Data: wspr.live, from WSPRnet reports",
  maxAgeSeconds: 900,
  storable: true,
},
{
  id: "energy-charts",
  kind: "level",
  // one SignalEntry per production_types name found in fixtures/energy-charts/iberia/public_power.es.json,
  // plus "frequency" — all under the Family "grid"
  signals: [
    { signal: "Hydro pumped storage consumption", family: "grid" },
    { signal: "Cross border electricity trading", family: "grid" },
    { signal: "Nuclear", family: "grid" },
    { signal: "Hydro Run-of-River", family: "grid" },
    { signal: "Biomass", family: "grid" },
    { signal: "Fossil hard coal", family: "grid" },
    { signal: "Fossil oil", family: "grid" },
    { signal: "Fossil gas", family: "grid" },
    { signal: "Hydro water reservoir", family: "grid" },
    { signal: "Hydro pumped storage", family: "grid" },
    { signal: "Others", family: "grid" },
    { signal: "Other renewables", family: "grid" },
    { signal: "Waste", family: "grid" },
    { signal: "Wind onshore", family: "grid" },
    { signal: "Solar", family: "grid" },
    { signal: "Load", family: "grid" },
    { signal: "Residual load", family: "grid" },
    { signal: "Renewable share of load", family: "grid" },
    { signal: "Renewable share of generation", family: "grid" },
    { signal: "frequency", family: "grid" },
  ],
  creditLine: "Data: energy-charts.info",
  maxAgeSeconds: 1800,
  storable: true,
},
{
  id: "ree",
  kind: "level",
  signals: [
    { signal: "real", family: "grid" },
    { signal: "forecast", family: "grid" },
    { signal: "scheduled", family: "grid" },
  ],
  creditLine: "Source: Red Eléctrica de España. Last updated <date>",
  maxAgeSeconds: 900,
  storable: true,
},
```

The 19 `energy-charts` signal names are read directly from the inspected fixture (see "Fixture facts confirmed by inspection") so the table's membership is traceable to the file, per Requirement 10.5. `sensor-community` and `wspr` each list exactly one `SignalEntry` whose `signal` equals the adapter id itself (Requirement 10.2) — there is only one meaningful "signal" a heartbeat witness produces (the fact of reporting), unlike a level witness's many named series.

`citizen-sensors`, `radio` and `grid` are new, and distinct from every Family already in the registry (`ripe-atlas-probes`, `routing`, `ioda-active-probing`, `ioda-telescope`, `ioda-search-traffic`) per Requirement 10.11. `energy-charts` and `ree` intentionally share the Family `grid` (Requirement 10.4 says so explicitly) even though they come from different adapters, because fusion must discount them together as one correlation block — both describe the same underlying electrical system.

**`witness-registry.test.ts` change (Requirement 14.4):** `REQUIRED_IDS` widens from the 3 existing ids to all 7:

```ts
const REQUIRED_IDS = [
  "ripe-atlas", "ioda", "ripestat",
  "sensor-community", "wspr", "energy-charts", "ree",
] as const;
```

together with the matching additions to `EXPECTED_CREDIT_LINES`. This is the only edit to that file; every other `it(...)` block in it (storable flags for the three existing ids, positive-integer `maxAgeSeconds`, non-empty signals, family lookup round-trip, the shared routing family, the "unknown signal returns undefined" case) is already written generically over `WITNESS_REGISTRY`/`REQUIRED_IDS` and needs no further change — it simply iterates four more entries once `REQUIRED_IDS` grows.

### Contract tests

Each new adapter's `adapter.test.ts` follows the existing `ripestat/contract.test.ts` pattern exactly (`findFixtures`, per-file assertions, a final "ran every fixture file" sanity check), with one deliberate difference: these four sources have fixtures committed in the repository, so a missing fixture folder or an empty event list makes the contract test **fail** with a message naming the folder (Requirement 11.17). It never skips, and no `describe.skip` appears in the four new contract tests:

- `sensor-community`: reads `sensors.json.gz`/`reports.json.gz` with `node:zlib`'s `gunzipSync` for every event folder; asserts success, zone validity, finite times, `read = kept + skipped`, no `Device_Event` anywhere in the shape (there is none to check structurally — `HeartbeatWitness` has no `events` field at all, so this is a type-level guarantee, reinforced by an explicit `expect("events" in result.witness).toBe(false)`), and the three named zone counts (`ES` 26, `ES-IB` 19, `ES-CN` 2) against `reference/iberia-witnesses.json`'s `sensorCommunity.zones`.
- `wspr`: same pattern against `receivers.json.gz`/`reports.json.gz`, checking `reference/iberia-witnesses.json`'s `wspr.zones` (`ES` 11, `FR` 2, `PT` 3 — note these are receiver counts, which is what `parseWsprArchive` outputs as devices).
- `energy-charts`: reads `public_power.<cc>.json`/`frequency.json`, checks the 97-points/900-seconds-apart and 241-points/1-second-apart facts directly off the parsed fixture (not a separate literal), checks null counts per series against the input, and confirms `Load` has at least one null.
- `ree`: reads `demand.json`, checks the 61-rows/300-seconds-apart fact, `certainty === "official"`, `lastUpdate` matches `reference/iberia-witnesses.json`'s `redElectrica.lastUpdate`, and that `creditLineFor` produces a line containing that date with no leftover `<date>` token.
- All four, plus the two WSPR/sensor live parsers, get inline (not fixture-file) hand-built examples for: truncated text (`malformed`), non-JSON text (`malformed`), wrong top-level shape (`unexpected_shape`), an out-of-2xx `HTTP_Status` with any body (`source_error`, message holding no body text), and one example per named skip reason from Requirements 3–9 — mirroring `ripestat/contract.test.ts`'s and `ioda/contract.test.ts`'s existing inline-example style, so no new test infrastructure is introduced.
- `energy-charts` and `ree` additionally get a repeated-time and a backwards-time example, each asserting `unexpected_shape` (Requirement 11.19).
- `wspr`'s live-parser test includes a `meta` column reorder case asserting identical output, and a missing-needed-column case asserting `unexpected_shape` (Requirement 11.20).
- No test opens a socket; the live-shaped examples (`sensor-community`'s and `wspr`'s live parsers) are small literals written inline in the test file itself, since no recorded live payload exists in `fixtures/` for either (Requirement 11.16).

## Data Models

```mermaid
classDiagram
    class AdapterResult
    class AdapterSuccess
    class AdapterFailure
    class HeartbeatWitness
    class HeartbeatReport
    class DeviceRecord
    class LevelWitness
    class REEWitness
    class IrregularSeries
    class IrregularPoint

    AdapterResult <|-- AdapterSuccess
    AdapterResult <|-- AdapterFailure
    AdapterSuccess --> HeartbeatWitness
    AdapterSuccess --> LevelWitness
    AdapterSuccess --> REEWitness
    HeartbeatWitness --> DeviceRecord : devices
    HeartbeatWitness --> HeartbeatReport : reports
    LevelWitness --> IrregularSeries
    REEWitness --|> LevelWitness
    IrregularSeries --> IrregularPoint
    IrregularPoint : t number
    IrregularPoint : value number or null
```

`HeartbeatWitness` deliberately has no field shaped like `DeviceEvent` — there is nothing in its TypeScript shape for an adapter to accidentally populate with an invented "down" event, which is how Requirement 1.3 ("SHALL return no Device_Event of any kind") is enforced at the type level rather than only by a runtime check.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Requirement 12 names eight criteria for properties (criteria 1 to 8), which become seven numbered properties below, and instructs that the task list give each of criteria 1 to 4 and 6 to 8 its own optional task (12.10); criterion 5 (the Skip_Report invariant) is folded into the robustness test's table rather than given a separate generator, because every payload Property 4 generates is already a free sample for it (see Testing Strategy). The alias-based "no call sign survives" property from an earlier draft is withdrawn along with the alias mechanism it tested: the device id of a WSPR receiver is now the call sign itself, trimmed and upper-cased, so there is nothing to hide and nothing to prove absent. Its place is taken by Properties 5, 6 and 7 below, which test the identity rule and the locator-length limit that replace it.

### Property 1: Heartbeat confluence

For all generated device lists and report lists accepted by a Heartbeat_Adapter (`sensor-community`'s or `wspr`'s archive parser), running the adapter on any permutation of the reports SHALL produce a deeply equal `Adapter_Result` to running it on the original order.

**Validates: Requirements 1.6, 2.11, 12.1**

### Property 2: Heartbeat output invariant

For all generated inputs accepted by a Heartbeat_Adapter, every `Heartbeat_Report` in the output SHALL name a `deviceId` that appears in `devices`, and every device in `devices` SHALL have a non-empty zone that is either an ISO 3166-1 alpha-2 code or a Region_Zone.

**Validates: Requirements 1.2, 1.7, 3.1, 3.2, 12.2**

### Property 3: Level series shape preservation

For all generated level payloads accepted by the `energy-charts` adapter or the `ree` adapter, each kept output series SHALL have exactly as many points as its matching input series, in the same time order, and a `null` (or absent, for `ree`) value at a given position of the input SHALL produce a `null` value at the corresponding position of the output.

**Validates: Requirements 8.4, 8.5, 9.1, 9.4, 9.5, 9.6, 12.3**

### Property 4: Robustness on truncated and malformed input

For all valid payloads of each of the six new parsers (`Sensor_Archive_Parser`, `Sensor_Live_Parser`, `WSPR_Archive_Parser`, `WSPR_Live_Parser`, `Energy_Charts_Adapter`, `REE_Adapter`), and for every prefix of that payload's text, the parser SHALL return an `Adapter_Result` and throw no exception.

**Validates: Requirements 2.4, 2.5, 2.6, 12.4**

### Property 5: Call sign identity is a pure function of the call sign

For all generated WSPR rows, two rows whose call signs are equal after trimming and conversion to upper case SHALL be given the same `deviceId`, and two rows whose call signs differ after trimming and conversion to upper case SHALL be given different `deviceId` values, by both `WSPR_Archive_Parser` and `WSPR_Live_Parser`.

**Validates: Requirements 7.6, 12.6**

### Property 6: Receiver identity agrees across payloads

For all pairs of generated WSPR payloads — one in the archive shape, one in the WSPR_Result_Object shape — that share a receiver, `WSPR_Archive_Parser` and `WSPR_Live_Parser` SHALL give that receiver the same `deviceId` in both results.

**Validates: Requirements 7.6, 12.7**

### Property 7: No locator longer than four characters

For all generated rows of both WSPR parsers, no `loc` value read into a device's position by `WSPR_Archive_Parser` or `WSPR_Live_Parser` SHALL be longer than four characters in the output.

**Validates: Requirements 7.8, 13.3, 12.8**

### Redundancy check across properties

Starting with the pair that looks most alike: Property 1 and Property 2 both start from "generate a heartbeat input and inspect the output," but they check different things. Property 1 is permutation invariance of the *reports* list specifically (a confluence property tied to the sort contract of Requirement 1.6), while Property 2 is a structural invariant that must hold for *any* single input, permuted or not (referential integrity between `reports` and `devices`, plus zone validity). Collapsing them would hide a bug where the adapter's invariant holds for the original order but breaks under a permutation, or vice versa — exactly the distinction the `witness-adapters` design already drew between its own Property 2 and Property 8.

As for Property 3, it generalizes across two different adapters (`energy-charts` and `ree`) because both share the identical "same length, same order, null stays null" contract on their respective series types (`LevelSeries` for `energy-charts`, `IrregularSeries` for `ree`); writing two near-identical properties for the two adapters would be redundant, so one property parameterized over "which adapter, which series kind" is used instead.

As for Property 4, it subsumes no other property and is subsumed by none: it is the only property that exercises the *malformed-text* and *truncated-text* paths at all, which none of the others touch. The Skip_Report invariant of Requirement 12.5 is not given its own property: every generated case that Property 4 accepts as a successful `Adapter_Result` is already a sample of `read = kept + skipped`, so checking it inside the same test (rather than writing a sixth, near-identical generator) avoids a redundant property while still covering the criterion.

Properties 5, 6 and 7 are kept distinct from each other even though they all concern WSPR receiver identity, because each isolates a different failure mode: Property 5 is about one parser's internal consistency (same input, same id; different input, different id — a metamorphic property that would catch, for example, a careless case-fold or an untrimmed space), Property 6 is about agreement *between* the two parsers on the *same* real-world receiver (which Property 5 cannot catch, since it never compares across parsers), and Property 7 is about a size bound on the output that has nothing to do with equality at all and needs its own generator shaped around locators of varying length, including ones deliberately longer than four characters. Merging any two would weaken the counterexample a failing run reports: a Property 6 failure should point at a cross-parser mismatch, not get lost inside a larger property that also checks equality-implies-equality. No further consolidation was found; together the seven numbered properties are the exact set Requirement 12.1–12.4 and 12.6–12.8 name, with 12.5 covered inside Property 4's test as noted above.

## Error Handling

- **Parse-time failures** (`malformed`, `unexpected_shape`, `source_error`) are checked first in every new adapter, exactly as in the existing three: a guard runs before any witness data is built, and the function returns immediately on the first failing guard, so a failure value structurally cannot carry a `witness`/`devices`/`series` field (mirrors the `witness-adapters` design's Property 9 guarantee, carried forward unchanged since `AdapterFailure`'s shape is untouched by this feature).
- **Per-record failures** (`bad_sensor`, `zone_conflict`, `duplicate_sensor`, `unknown_sensor`, `bad_report`, `bad_zone`, `no_zone`, `bad_reading`, `bad_receiver`, `duplicate_device`, `unknown_receiver`, `bad_row`, `bad_series`) never abort a new adapter; each increments `SkipReport.byReason[reason]` via the existing shared `createSkipCounter()` from `result.ts` (reused unchanged — no new counter implementation is needed, and the `read = kept + skipped` invariant is therefore guaranteed by construction for the new adapters exactly as it already is for the three existing ones) and the record is excluded from the output.
- **No new adapter throws.** `JSON.parse` (inside the shared `readInput`), `Date.parse` (for `sensor-community`'s live `timestamp` and `ree`'s `lastUpdate`), and the Maidenhead-locator conversion are each wrapped so that a thrown exception becomes the matching `Adapter_Error` or skip reason rather than propagating — the same pattern `ioda/adapter.ts`'s outer `try`/`catch` and `ripestat/adapter.ts`'s `readStartTime`'s inner `try`/`catch` already use.
- **Call sign handling** in `wspr`'s error branches follows the same per-record-failure path as every other adapter: a row with a bad call sign is counted under `bad_row` and excluded, nothing more. There is no longer a containment rule to enforce in message strings, because the call sign is the public device id and may appear in output, in a `deviceId` field, or (per Requirement 13.1) next to the credit line of `wspr` — unlike every other witness's `deviceId`, which stays internal to counting.

## Privacy

Aligned with Requirement 13 and `.kiro/steering/privacy.md`:

- A `deviceId` exists for counting and following a device across requests. No consumer shows a `deviceId` to a user, with one exception: the `deviceId` of a WSPR receiver is its call sign, and a consumer may show it next to the credit line of `wspr`, exactly as `privacy.md` allows for "the amateur radio call sign" (Requirement 13.1). No other adapter's `deviceId` is ever displayed.
- A WSPR receiver's position never carries more precision than a four-character locator, in either parser (6.2, 7.8); the output never holds a locator longer than four characters (7.9, 13.3, Property 7). `sensor-community`'s live parser rounds coordinates to one decimal (5.3, 13.2); its archive parser passes through whatever precision the already-reduced fixture carries, never adding precision the source did not give (13.2).
- Nothing about the operator of a receiver is added anywhere in `wspr`: no name, no licence record, no lookup of any kind (7.10, 13.4). The call sign is the one and only identifying fact the adapter carries, matching `privacy.md`'s "The observatory adds nothing about the operator."
- There is no alias, no per-payload mapping and no hashing of the call sign. The withdrawn alias mechanism (`rx00`, `rx01`, …) and the property that checked no call sign appeared in output are gone along with it: the call sign is public, is the only stable key of a receiver, and is meant to be kept as the id, per `privacy.md` and `docs/SOURCES.md`.
- No secret, token, email address or local path appears in the adapters' code or tests, and no source logo or third-party brand image is emitted anywhere (13.5).
- The Witness_Registry provides the Credit_Line for a result shown together with its Registry_Entry; for `ree` the Credit_Line is completed with that result's own date of last update, never a different one (13.6).

## Testing Strategy

**Unit tests** (`adapter.test.ts` per new witness folder, the one extended assertion in `witness-registry.test.ts`):
- Contract tests against every fixture file, per Requirement 11 (see Components and Interfaces → Contract tests above for the exact assertions), following the existing `ripestat`/`ioda` contract-test structure (`findFixtures`, per-file checks, a final "ran every fixture file" sanity assertion; unlike the older tests, a missing fixture folder fails and never skips) so the four new contract tests read as the same pattern reviewers already know.
- One example each, per new parser, for malformed text, truncated JSON, unexpected top-level shape, and (where applicable) an out-of-2xx status — asserting the exact `Adapter_Error.code`, matching Requirement 11.13/11.14.
- Registry unit tests: the single `REQUIRED_IDS` widening plus matching credit lines (Requirement 14.4); every other existing assertion in `witness-registry.test.ts` already generalizes over `WITNESS_REGISTRY` and needs no new test code.

**Property tests** (`*.property.test.ts`, fast-check, minimum 100 runs per property, per Requirement 12.9):

Generators needed, added to `src/test-support/generators.ts` alongside the existing `probeArb`/`epochSecondsArb`/etc.: random valid `sensor-community` sensor/report pairs (controllable fractions of region-matching vs country-only vs bad zones, duplicate `sensor_id`s, zone conflicts); random valid `wspr` receiver/report pairs and random valid `WSPR_Result_Object`s (controllable column order, missing columns, bad rows, call signs with mixed case and surrounding whitespace so Property 5 and Property 6 can exercise the trim/upper-case rule, and locators of varying length, including some longer than four characters, for Property 7); random valid `energy-charts`/`ree` level payloads (controllable null positions, series counts, row counts); and the existing text-truncation generator, reused and extended to the six new parsers' serialized payloads for Property 4.

Each property test is tagged with its design property, e.g.:

```ts
// Feature: field-witnesses, Property 6: For all pairs of generated WSPR payloads that share
// a receiver, the archive and live parsers SHALL give that receiver the same deviceId.
test.prop([...], { numRuns: 100 })("…", (...) => { ... });
```

Property 3's single test file (named `series-shape.property.test.ts`, living in `src/energy-charts/` per the module layout above, since that is where the shared series-building helper pattern is most naturally exercised first) parameterizes over both adapters by taking the adapter function and its result-series-extraction logic as part of the generated case, rather than writing two separate files — this keeps the one property as one test, matching Requirement 12's "each of the seven properties [1–4, 6–8]... its own optional task" (one task, one property, one test target, even though the property ranges over two adapters).

Property 4 extends the existing top-level `robustness.property.test.ts` file's parser table (see Module layout) rather than creating six new files, since that file already is "the one property, many parsers" test and the requirement describes the robustness property the same way; the same test also checks `read = kept + skipped` on every generated success (Requirement 12.5), so no separate property or file is written for that criterion.

Properties 5, 6 and 7 share one file, `identity.property.test.ts` in `src/wspr/`, since all three draw from the same call-sign/locator generator and all three are specific to the `wspr` folder; each still gets its own `test.prop` block and its own tag, per Requirement 12's "each... its own optional task."

**What is explicitly NOT property-tested**: the registry's four new static entries (fixed, hand-authored constants — example-based assertions in `witness-registry.test.ts` are the right tool, exactly as for the three existing entries) and the exact fixture-file numeric facts (97/900, 241/1, 61/300 — these are properties of one specific recorded file, not universal properties of the adapter, so they are contract-test assertions, per Requirement 11.18, not PBT).
