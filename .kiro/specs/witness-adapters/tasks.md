# Implementation Plan: witness-adapters

## Overview

Implementation is TypeScript (strict, ES modules, Node 24), as fixed by the design. Work proceeds bottom-up: shared types and helpers, hand-written guards, the Witness_Registry, the three adapters with example tests, contract tests against `fixtures/`, the fixture fetcher, `.gitignore`, and then the property tests. The last task runs lint, typecheck and the test suite.

Each of the 9 correctness properties in the design is its own optional task, so each can be run and reported separately (Requirement 10.11). Every other task, including all example, contract and fetcher tests, is required.

Constraints that apply to every task:

- Do not modify anything under `reference/`, `fixtures/ripe-atlas/` or `.kiro/steering/`. They are protected.
- Leave `fixtures/sensor-community`, `fixtures/wspr`, `fixtures/energy-charts` and `fixtures/ree` alone.
- Do not commit. Leave all changes in the working tree.
- No network access in `packages/adapters`: no `fetch`, no sockets, no `Date.now()`, no `node:` imports in adapter source. Test files may use `node:fs`, `node:path` and `node:zlib` to read fixtures from disk.
- Do not run `npm run fixtures:fetch` against the real hosts. The build machine cannot reach them (Requirement 9.16). The fetcher is only exercised with a fake `fetch`.
- Never print or log a `deviceId` outside tests, and put no secret, token, email address or local path in code or tests (Requirement 11).

## Tasks

- [x] 1. Shared types and error/skip helpers
  - [x] 1.1 Create `packages/adapters/src/types.ts`
    - Define `Zone`, `Network`, `DeviceRecord`, `Population`, `DeviceEvent`, `DeviceWitness`, `LevelSeries`, `IrregularPoint`, `IrregularSeries`, `LevelWitness`, `SkipReport`, `AdapterError`, `AdapterErrorCode`, `AdapterSuccess`, `AdapterFailure` and `AdapterResult` exactly as in the design.
    - `AdapterSuccess` and `AdapterFailure` are disjoint union members, so a failure value cannot carry witness data.
    - The code must compile under `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 3.7_

  - [x] 1.2 Create the error and skip helpers in `packages/adapters/src/result.ts`
    - A skip counter that records `read`, `kept` and per-reason skips and produces a `SkipReport` with `read = kept + skipped`.
    - Constructors for `AdapterSuccess` and for `AdapterFailure` with the three error codes.
    - A text-or-value input helper: if the input is a string, parse it inside `try`/`catch` and return a `malformed` failure on any exception, otherwise pass the parsed value through. It must never throw.
    - Remove the placeholder `passthrough` in `packages/adapters/src/index.ts` and delete `packages/adapters/src/index.test.ts` and `packages/adapters/src/index.property.test.ts`. Leave `index.ts` as a re-export of `types.ts` and `result.ts` for now.
    - _Requirements: 2.1, 2.2, 2.4, 3.2, 3.6, 3.9_

  - [x] 1.3 Write unit tests in `packages/adapters/src/result.test.ts`
    - Skip counter: `read = kept + skipped` after mixed keep and skip calls, and `byReason` sums to `skipped`.
    - Text helper: valid JSON text, text cut mid-token, an empty string and non-JSON text give the expected value or a `malformed` failure and never throw.
    - A failure value has no `witness` field.
    - _Requirements: 3.2, 3.6, 3.7, 3.9_

- [x] 2. Hand-written type guards
  - [x] 2.1 Create `packages/adapters/src/ripe-atlas/guards.ts` and `guards.test.ts`
    - Guards for the probe archive (`{ meta, objects[] }`), a probe object, the connection log (bare array) and a connection record.
    - Plain `(x: unknown) => x is T` predicates. Add no schema library.
    - Tests: accepts a minimal valid shape, rejects a missing `objects`, a non-array `objects`, a non-array log, and a record with a wrongly typed field.
    - _Requirements: 3.1, 3.3, 3.5_

  - [x] 2.2 Create `packages/adapters/src/ioda/guards.ts` and `guards.test.ts`
    - Guards for the response envelope (`{ data: [], error }`), a series, and the numbers-and-nulls check for `values` (rejecting nested lists and objects).
    - Tests: accepts a flat series and a list of series, rejects a missing `data`, a series with a nested value, and a series with a missing or non-positive `step`.
    - _Requirements: 3.1, 3.3, 6.2, 6.3, 6.4_

  - [x] 2.3 Create `packages/adapters/src/ripestat/guards.ts` and `guards.test.ts`
    - Guards for the response envelope (`{ status, data: { stats: [] } }`) and a `stats` item, including `timeline[0].starttime` and the three counters.
    - Tests: accepts a minimal valid item, rejects a missing `data.stats`, an empty `timeline`, and an item whose `starttime` is not a valid date-time.
    - _Requirements: 3.1, 3.3, 7.4_

- [x] 3. Witness registry
  - [x] 3.1 Create `packages/adapters/src/registry/witness-registry.ts`
    - Export `SignalEntry`, `RegistryEntry`, the typed constant `WITNESS_REGISTRY` with the entries `ripe-atlas`, `ioda` and `ripestat`, and the lookups `lookupSignal` and `findEntry` as in the design.
    - Use the exact credit lines of Requirement 4.3, `storable` true for `ripe-atlas` and false for the other two, and the `maxAgeSeconds` values 900, 3600 and 21600.
    - Signals of `ioda`: `ping-slash24`, `bgp`, `merit-nt`, `gtr`, `gtr-norm`. Signals of `ripestat`: `v4_prefixes_ris`, `v6_prefixes_ris`, `asns_ris`. `ioda`'s `bgp` and all three `ripestat` signals share the routing Family.
    - `lookupSignal` returns `undefined` for an unknown signal and never a default Family.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11_

  - [x] 3.2 Write unit tests in `packages/adapters/src/registry/witness-registry.test.ts`
    - Each required `id` is present exactly once; `storable` values; the exact credit lines.
    - `lookupSignal` returns `undefined` for an unknown signal; `ioda` `bgp` and the `ripestat` signals share one Family; every `maxAgeSeconds` is a positive integer; every entry has a non-empty `signals` list.
    - _Requirements: 4.1, 4.3, 4.4, 4.6, 4.8, 4.9_

- [x] 4. ripe-atlas adapter
  - [x] 4.1 Implement `parseProbeArchive` in `packages/adapters/src/ripe-atlas/adapter.ts`
    - Accept parsed JSON or text. Return one `DeviceRecord` per probe with a `country_code`: `deviceId` from `id`, upper-cased `zone`, `network` from `asn_v4`, and `lat` and `lon` unaltered.
    - `Population.count` per zone is the number of probes with `status_name === "Connected"`. `Population.devices` lists every kept probe of the zone.
    - Skip a probe without `country_code` under `no_country`. Keep the first of a repeated `id` and count the rest under `duplicate_device`, by position in the input.
    - `malformed` for text that does not parse, `unexpected_shape` for a wrong top-level shape. There is no `source_error` for this adapter.
    - _Requirements: 3.2, 3.3, 3.5, 3.6, 3.9, 5.1, 5.2, 5.3, 5.12, 5.13_

  - [x] 4.2 Implement `parseConnections` in `packages/adapters/src/ripe-atlas/adapter.ts`
    - Map `disconnect` to `down` and `connect` to `up`. Take `zone` from the matching probe. Copy `asn` into `network` as given, including `null`, and never backfill it from the archive.
    - Skip a record with an absent or zone-less probe under `unknown_probe`, and a record with another `event` value under `unknown_event`.
    - Keep every `down` record of a probe as its own event. Sort the events by `t`, then `deviceId`, then `kind`.
    - A failure result carries no events and no populations.
    - _Requirements: 3.2, 3.3, 3.5, 3.6, 3.7, 3.9, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11_

  - [x] 4.3 Write example tests in `packages/adapters/src/ripe-atlas/adapter.test.ts`
    - Hand-built inputs for: country counts and `Connected` population, `no_country`, `duplicate_device` (first kept), `unknown_probe`, `unknown_event`, null `asn` kept as `null`, several `down` records for one probe all kept, order-independent sorted output, and uppercase zone.
    - Add `malformed` (text cut before its end, and non-JSON text) and `unexpected_shape` examples with an exact `AdapterError.code` check.
    - _Requirements: 3.2, 3.3, 3.5, 5.1 to 5.13, 8.11_

- [x] 5. ioda adapter
  - [x] 5.1 Implement `parseSignals` in `packages/adapters/src/ioda/adapter.ts`
    - Signature `parseSignals(input: unknown, zone: Zone)`, accepting parsed JSON or text.
    - Return `source_error` when the response `error` is not null, before reading any series. Return `unexpected_shape` or `malformed` as appropriate.
    - Flatten items of `data` that are lists of series. Keep a series only when `values` holds numbers and nulls (otherwise skip under `nested_values`) and `from` is numeric and `step` is positive (otherwise skip under `bad_series_header`).
    - Emit `LevelSeries { kind: "regular", zone, signal: datasource, from, step, values }`, nulls kept, input order kept, and no other response field copied. Series with a datasource that is not in the registry are still returned.
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.9, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8_

  - [x] 5.2 Write example tests in `packages/adapters/src/ioda/adapter.test.ts`
    - Flat and nested `data`, `nested_values`, `bad_series_header`, null values preserved, two series with the same datasource in input order, unknown datasource still returned, only the figures copied (no `metadata`, `perf` or `copyright` in the output).
    - Add `malformed` (text cut before its end, and non-JSON text), `unexpected_shape` and `source_error` examples with an exact `AdapterError.code` check.
    - _Requirements: 3.2, 3.3, 3.4, 6.1 to 6.8, 8.11_

- [x] 6. ripestat adapter and package exports
  - [x] 6.1 Implement `parseCountryRoutingStats` in `packages/adapters/src/ripestat/adapter.ts`
    - Signature `parseCountryRoutingStats(input: unknown, zone: Zone)`, accepting parsed JSON or text.
    - Return `source_error` when `status` is not `"ok"`, before iterating `stats`.
    - Read `t` from `timeline[0].starttime` as UTC epoch seconds. Skip an item with no, empty or invalid timeline under `bad_timeline`. Wrap date parsing in `try`/`catch`.
    - Read each of the three counters independently. Leave out a `-1` or `null` value under `no_value` without affecting the other counters of the same item.
    - Always return three `IrregularSeries`, each sorted by `t` ascending. A single `stats` item gives at most one point per series and no error. Copy no other response field.
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.9, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8_

  - [x] 6.2 Write example tests in `packages/adapters/src/ripestat/adapter.test.ts`
    - Three series returned, UTC conversion of `starttime`, `-1` and `null` left out under `no_value` while the other counters of the item remain, `bad_timeline`, single-item response, unsorted input gives sorted points, only the figures copied.
    - Add `malformed` (text cut before its end, and non-JSON text), `unexpected_shape` and `source_error` examples with an exact `AdapterError.code` check.
    - _Requirements: 3.2, 3.3, 3.4, 7.1 to 7.8, 8.11_

  - [x] 6.3 Wire the package exports in `packages/adapters/src/index.ts`
    - Re-export all types, the three adapter functions, the registry constant and its lookups.
    - Confirm that no file under `packages/adapters/src` (outside `*.test.ts`) imports from `apps/`, `scripts/`, or a `node:` module, and calls `fetch` or `Date.now()`. Add a small test, `packages/adapters/src/boundaries.test.ts`, that scans the non-test source files and fails on those patterns.
    - _Requirements: 1.1, 2.2, 2.3, 4.11, 11.5_

- [x] 7. Contract tests against fixtures
  - [x] 7.1 Add the ripe-atlas contract test to `packages/adapters/src/ripe-atlas/contract.test.ts`
    - For every event folder in `fixtures/ripe-atlas/`, read `connections.json.gz` and `probes.json.gz` with `node:zlib` `gunzipSync` and pass the parsed JSON to the adapter. Read the fixtures only, never write to them.
    - Check: success, every zone is an upper-case alpha-2 code, every time value is finite, `read = kept + skipped`, the connected count of every listed country equals `probesConnected` in `reference/expected.json`, and Cuba's is zero, skip counts are reported, and `events.length + skipped` equals the number of connection records read.
    - _Requirements: 8.1, 8.4, 8.5, 8.6, 8.10, 8.12_

  - [x] 7.2 Add the ioda contract test to `packages/adapters/src/ioda/contract.test.ts`
    - Run the adapter on every `<CC>.json` and `<CC>.minus{1,2,3}w.json` file under `fixtures/ioda/` (event subfolders included), skipping `README.md`.
    - Check: success, upper-case alpha-2 zone, finite time values, `read = kept + skipped`, and, for event files `<CC>.json` only, at least one series with `signal === "ping-slash24"` and one with `signal === "bgp"`. Control files `<CC>.minus{1,2,3}w.json` must pass all other checks but may lack a signal: the source returned no `ping-slash24` for `PK.minus3w.json` and `LK.minus2w.json`.
    - If `fixtures/ioda` has no payload files, register the suite with `describe.skip` or `it.skip` and a message that names `npm run fixtures:fetch`.
    - _Requirements: 8.2, 8.4, 8.5, 8.7, 8.8, 8.10_

  - [x] 7.3 Add the ripestat contract test to `packages/adapters/src/ripestat/contract.test.ts`
    - Run the adapter on every `<CC>.json` file under `fixtures/ripestat/` (event subfolders included), skipping `README.md`.
    - Check: success, upper-case alpha-2 zone, finite time values, `read = kept + skipped`.
    - If `fixtures/ripestat` has no payload files, register the suite with `describe.skip` or `it.skip` and a message that names `npm run fixtures:fetch`.
    - _Requirements: 8.3, 8.4, 8.5, 8.9, 8.10_

- [x] 8. Fixture fetcher
  - [x] 8.1 Implement `scripts/fixtures-fetch/run.ts`
    - Export `FetchDeps { fetch, pause }`, `FetchReport { downloaded, skipped, failed, failures }` and `run(deps)`. `run` calls no global `fetch`.
    - Read `reference/events.json` and compute each Event_Window as `[onset - 5 h, onset + 3 h)` from `assumedOnsetUtc`. Time is derived from the file, not from `Date.now()`.
    - For each event and country: one IODA request into `fixtures/ioda/<event>/<CC>.json`, three IODA requests for the same hours one, two and three weeks earlier into `<CC>.minus1w.json`, `.minus2w.json`, `.minus3w.json`, and one RIPEstat `country-routing-stats` request with `resolution=5m` and `sourceapp=flatline-observatory` into `fixtures/ripestat/<event>/<CC>.json`.
    - Call `deps.pause(2000)` between two consecutive requests to the same host. Pace `api.ioda.inetintel.cc.gatech.edu` and `stat.ripe.net` independently.
    - If the target file exists, do not send the request and count it as skipped. On a network error or non-2xx status, write nothing, record `{ url path, status }` in `failures` and continue.
    - Write only under `fixtures/ioda/` and `fixtures/ripestat/`. Need no API key and store no secret.
    - Add a thin entry (for example `scripts/fixtures-fetch/main.ts`) that passes the real `fetch` and a timer-based pause, prints the downloaded, skipped and failed counts, and sets a non-zero exit code when `failed > 0`. Do not execute it.
    - Replace the root `package.json` `fixtures:fetch` script with a command that runs that entry with Node 24's TypeScript loader.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.12, 9.14_

  - [x] 8.2 Write unit tests in `scripts/fixtures-fetch/run.test.ts`
    - Use a fake `fetch` that returns canned responses and a fake `pause` that records its arguments, in a temporary directory. No network request is made.
    - Cover: downloads and written paths, the Event_Window values in the request URLs, the `minus1w`/`minus2w`/`minus3w` files, `sourceapp` and `resolution=5m` on every RIPEstat request, an existing file left unchanged and counted as skipped, a failed request that writes nothing and lets the run continue with the failure reported, the exit-code decision for `failed > 0` and `failed === 0`, pause of 2000 ms between consecutive requests to the same host and none across different hosts, and no write outside the two target folders.
    - Add `scripts/**/*.test.ts` to the `include` list in `vitest.config.ts`, and make sure `tsconfig.node.json` (or the config that covers `scripts/`) type-checks the new files. Leave the existing `scripts/hooks` tests running.
    - _Requirements: 9.8, 9.9, 9.10, 9.11, 9.14, 9.15, 9.16_

- [x] 9. Repository ignore rules
  - [x] 9.1 Confirm and test the `.gitignore` entries
    - `.gitignore` must keep `fixtures/ioda/*` and `fixtures/ripestat/*` ignored, with the `README.md` of each folder kept. Add the entries only if they are missing, and leave the other lines unchanged.
    - Add a small test (for example in `scripts/fixtures-fetch/gitignore.test.ts`) that reads `.gitignore` and asserts both ignore patterns are present.
    - _Requirements: 9.13, 11.2_

- [x] 10. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Property tests
  - Each sub-task is optional and independent, so it can be run and reported on its own. Use fast-check with at least 100 runs per property. Name every file `*.property.test.ts` and keep it next to the code it tests. Tag each test with `// Feature: witness-adapters, Property N: ...` as in the design.
  - Shared generators live in `packages/adapters/src/test-support/generators.ts`. A property task creates that file if it is absent and otherwise extends it, adding only what it needs. It contains no network, file system or time access.
  - _Requirements: 10.9, 10.10, 10.11_

  - [x]* 11.1 Write property test for robustness on truncated and malformed input
    - **Property 1: Robustness on truncated and malformed input**
    - File: `packages/adapters/src/robustness.property.test.ts`. For valid payloads of each of the three adapters, every text prefix (including the empty prefix) returns an `AdapterResult` and throws nothing.
    - **Validates: Requirements 3.2, 3.6, 10.1**

  - [x]* 11.2 Write property test for connection-log order independence
    - **Property 2: Connection-log order independence**
    - File: `packages/adapters/src/ripe-atlas/order-independence.property.test.ts`. Any permutation of the records gives a deeply equal result.
    - **Validates: Requirements 2.5, 5.10, 10.2**

  - [x]* 11.3 Write property test for event count never exceeding records read
    - **Property 3: Event count never exceeds records read**
    - File: `packages/adapters/src/ripe-atlas/event-count.property.test.ts`. `events.length <= read` and `events.length === read - skipped`.
    - **Validates: Requirements 5.8, 5.9, 10.3**

  - [x]* 11.4 Write property test for valid output zones
    - **Property 4: Every output zone is a known, valid zone**
    - File: `packages/adapters/src/ripe-atlas/zones.property.test.ts`. Every zone is an upper-case alpha-2 code and every event zone has a Population in the same result.
    - **Validates: Requirements 1.3, 5.5, 10.4**

  - [x]* 11.5 Write property test for exact skip accounting
    - **Property 5: Skip accounting is exact**
    - File: `packages/adapters/src/skip-accounting.property.test.ts`. For payloads of each adapter, `read = kept + skipped` and `skipped` equals the sum of `byReason`.
    - **Validates: Requirements 3.5, 3.9, 10.5**

  - [x]* 11.6 Write property test for IODA series length
    - **Property 6: IODA series length is preserved**
    - File: `packages/adapters/src/ioda/series-length.property.test.ts`. Each returned series has as many `values` as its source series.
    - **Validates: Requirements 6.1, 6.6, 10.6**

  - [x]* 11.7 Write property test for sorted and clean RIPEstat series
    - **Property 7: RIPEstat series are sorted and clean**
    - File: `packages/adapters/src/ripestat/sorted-clean.property.test.ts`. Points are sorted by `t` ascending and no value is `-1` or `null`.
    - **Validates: Requirements 7.3, 7.6, 10.7**

  - [x]* 11.8 Write property test for idempotence
    - **Property 8: Idempotence**
    - File: `packages/adapters/src/idempotence.property.test.ts`. Applying each adapter twice to the same input gives deeply equal results.
    - **Validates: Requirements 2.5, 10.8**

  - [x]* 11.9 Write property test for error results carrying no witness data
    - **Property 9: Error results carry no partial witness data**
    - File: `packages/adapters/src/error-results.property.test.ts`. Whenever an adapter returns an `AdapterError` of any code, the result has no events, populations or series.
    - **Validates: Requirements 3.7, 3.8**

- [x] 12. Final check - lint, typecheck and tests
  - Run `npm run lint`, `npm run typecheck` and `npm test`, and fix any failure in the files this spec created or changed. Do not edit `reference/`, `fixtures/ripe-atlas/` or `.kiro/steering/` to make a check pass.
  - Do not run `npm run fixtures:fetch`. Do not commit.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.6, 2.2, 2.3, 8.10, 9.16_

- [x] 13. Keep probes without coordinates
  - [x] 13.1 Make probe coordinates nullable
    - Make `DeviceRecord.lat` and `lon` `number | null` in `packages/adapters/src/types.ts`.
    - In `parseProbeArchive`, keep a probe with a country and absent or null coordinates, with `lat` and `lon` null, and count it in the Population when it is Connected.
    - Return `bad_probe` only for a probe that fails the shape guard (`id` missing or not a number, or a wrongly typed field). A missing country stays `no_country`.
    - Update the tests and generators that assume finite coordinates. The contract test checks that coordinates are finite or null. Shared generators may produce null coordinates.
    - _Requirements: 1.1, 5.1, 5.14, 5.15, 5.16_

  - [x] 13.2 Write an example test for probes without coordinates
    - In `packages/adapters/src/ripe-atlas/adapter.test.ts`, check that a Connected probe with a country and no coordinates (absent, and null) is kept, is counted in its Population, and has `lat` and `lon` null.
    - _Requirements: 5.14_

  - [x] 13.3 Run lint, typecheck and tests
    - Run `npm run lint`, `npm run typecheck` and `npm test`, and fix failures in this spec's files.
    - Do not edit `reference/`, `fixtures/` or `.kiro/steering/`. Do not commit.
    - _Requirements: 8.6_

## Notes

- Tasks marked with `*` are optional property tests. Each property has its own task so it can be run and reported separately (Requirement 10.11).
- Contract tests for `ioda` and `ripestat` skip with a message naming `npm run fixtures:fetch` until those fixtures exist locally. The `ripe-atlas` contract test always runs because its fixtures are committed.
- The pause between fetcher requests is 2000 ms per host, as recorded in the design (Open point 2).
- Property tests never read the network or the file system. Contract tests read fixtures from disk only.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "2.1", "2.2", "2.3", "3.1"] },
    { "id": 3, "tasks": ["3.2", "4.1", "5.1", "6.1"] },
    { "id": 4, "tasks": ["4.2"] },
    { "id": 5, "tasks": ["4.3", "5.2", "6.2"] },
    { "id": 6, "tasks": ["6.3"] },
    { "id": 7, "tasks": ["7.1", "7.2", "7.3", "8.1"] },
    { "id": 8, "tasks": ["8.2"] },
    { "id": 9, "tasks": ["9.1"] },
    { "id": 10, "tasks": ["10"] },
    { "id": 11, "tasks": ["11.1"] },
    { "id": 12, "tasks": ["11.2"] },
    { "id": 13, "tasks": ["11.3"] },
    { "id": 14, "tasks": ["11.4"] },
    { "id": 15, "tasks": ["11.5"] },
    { "id": 16, "tasks": ["11.6"] },
    { "id": 17, "tasks": ["11.7"] },
    { "id": 18, "tasks": ["11.8"] },
    { "id": 19, "tasks": ["11.9"] },
    { "id": 20, "tasks": ["12"] },
    { "id": 21, "tasks": ["13.1"] },
    { "id": 22, "tasks": ["13.2"] },
    { "id": 23, "tasks": ["13.3"] }
  ]
}
```
