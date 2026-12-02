# Design Document

## Overview

This feature replaces the placeholder `packages/adapters/src/index.ts` with three pure adapters (`ripe-atlas`, `ioda`, `ripestat`), a Witness_Registry that describes them, a fixture fetcher script, contract tests against `fixtures/`, and property tests with fast-check. Every adapter takes a parsed payload (or its text) and a context object and returns an `Adapter_Result` — it never throws, never touches the network, the file system or `Date.now()`.

Two common shapes carry every source into the engine:

- **Device_Witness**: a `Population` per zone plus a stream of `Device_Event`s (`"up"` / `"down"`). Produced today only by `ripe-atlas`.
- **Level_Witness**: one or more `Level_Series`/`Irregular_Series` per zone. Produced by `ioda` (regular, fixed-step series) and `ripestat` (irregular points).

The Witness_Registry is a typed constant, read by the engine and the apps, that attaches `maxAgeSeconds`, `creditLine`, `storable` and a `Family` to every signal a source can emit, so fusion and staleness logic never need to know about sources by name.

## Research notes

Inspected to ground this design: `docs/SOURCES.md`, `fixtures/README.md`, `reference/METHOD.md`, the real fixture bytes under `fixtures/ripe-atlas/iberia`, `fixtures/ioda/iberia`, `fixtures/ripestat/iberia`, the workspace `package.json`, `tsconfig.base.json`/`tsconfig.json`, and `packages/adapters/{package.json,tsconfig.json,src/index.ts}`.

Findings that shape the design:

- `fixtures/ioda/<CC>.json` has top-level `{ type, metadata, requestParameters, error, perf, data, copyright }`. `data` is an array whose items are either a series object or an array of series objects (confirmed: `ES.json`'s `data[0]` is itself a list). A real response carries more datasources than the four named in requirements — `mozilla`, `ping-slash24-latency`, `ping-slash24-loss` were observed alongside `ping-slash24`, `bgp`, `merit-nt`, `gtr`, `gtr-norm`. The registry only needs entries for the datasources requirement 4.7 names; others pass through the adapter (Requirement 6.1 has no source filter) but have no Family lookup (Requirement 4.8).
- `fixtures/ripestat/<CC>.json` has top-level `{ messages, see_also, version, data_call_name, data_call_status, cached, query_id, process_time, server_id, build_version, pipeline, status, status_code, time, data }`, with `data.stats[]` holding `timeline[]`, `v4_prefixes_ris`, `v6_prefixes_ris`, `asns_ris` and more (`v4_prefixes_ris_json` etc. in the full payload). Only `timeline[0].starttime` and the three named counters are used, per Requirement 7.8.
- `fixtures/ripe-atlas/<event>/connections.json.gz` is a flat JSON array of `{ timestamp, prb_id, event, asn }` (no `controller` field in the trimmed fixture, consistent with `fixtures/README.md`). `probes.json.gz` is `{ meta, objects[] }` with `{ id, country_code, asn_v4, status_name, is_anchor, latitude, longitude }`.
- The workspace has no `scripts/` content yet and no `fixtures:fetch` implementation (the root script is a placeholder that exits 1). This spec fills both.
- `tsconfig.base.json` sets `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `isolatedModules`, `types: []` — adapters code must satisfy all four, which affects how optional fields (e.g. `network: number | null`) and array indexing are typed.
- `vitest.config.ts` already includes `packages/*/src/**/*.test.ts`, so `*.property.test.ts` files need no config change (the glob matches any `*.test.ts`, and `*.property.test.ts` ends in `.test.ts`).

### Open point 1 — `maxAgeSeconds` per witness/signal

`docs/SOURCES.md` states the natural cadence of each source. A witness is "stale" once it is older than a small multiple of its own publication interval, matching the `data-truth` steering ("Every source has a maximum age"). The registry needs one value per `Registry_Entry` (Requirement 4.9), applied uniformly to every signal of that entry — no source in this spec publishes its different signals at different rates in a way that changes the staleness contract.

| Registry id | Cadence evidence from `docs/SOURCES.md` | `maxAgeSeconds` | Reasoning |
| --- | --- | --- | --- |
| `ripe-atlas` | Connection log: ~1,900 events/hour worldwide; the cron that will consume this runs every minute (per `tech.md`). Probe metadata archive is published once per day. | `900` (15 min) | The connection log is the live signal the engine polls; a probe silent in the archive is replaced the next day, but the event stream itself should never be older than a few collector cycles. 15 minutes is generous against a 1-minute cron (comfortably tolerates a few missed runs) while still catching a source outage well inside the 20-minute sliding window `reference/METHOD.md` uses for peak detection. |
| `ioda` (all signals) | `ping-slash24` steps every 600 s, `bgp` and `merit-nt` every 300 s, `gtr`/`gtr-norm` every 1800 s. | `3600` (1 h) | One entry covers every `ioda` signal (Requirement 4.2 ties `maxAgeSeconds` to the Registry_Entry, not the Signal_Entry). 1 hour is at least double the slowest named cadence (`gtr`/`gtr-norm` at 1800 s) so a single missed IODA poll from the 1-minute cron never marks the witness stale, while a real multi-hour outage of the IODA API is still caught before it silently feeds hour-old "all quiet" data into fusion. |
| `ripestat` | Points are irregular; `reference/METHOD.md` and `docs/SOURCES.md` both note a quiet period can return very few points over a multi-hour window, down to a single point for two of the 17 reference zones. | `21600` (6 h) | Because RIPEstat's own cadence is irregular and can legitimately go hours between points during calm periods, a short `maxAgeSeconds` would mark it stale on perfectly healthy quiet days. 6 hours is short enough to catch "the source stopped answering" while being longer than the quietest observed real gaps in the reference data. |

### Open point 2 — pause between fetcher requests

`docs/SOURCES.md` and the source terms give no numeric rate limit for either host the fetcher calls:

- RIPEstat's terms (art. 3) ask only for `sourceapp` on "regular use". They state no numeric limit.
- IODA publishes no terms beyond a copyright notice, so it states no numeric limit either.
- `energy-charts.info` publishes "2 requests per minute", but it is a different source that this fetcher does not call. Its limit is not comparable and does not anchor the choice here.

The fetcher is a batch, one-off script (`npm run fixtures:fetch`) that sends a few hundred requests in total, not a cron hitting these hosts continuously. Requirement 9.7 only requires "a fixed pause between two consecutive requests to the same host." Design choice: **2000 ms (2 seconds)** between consecutive requests to the same host, for both hosts. Reasoning: with no published limit to follow, 2 seconds is a polite, conservative pace for a one-off run of this size. Each host (`ioda` vs `ripestat`) is paced independently, since they are different hosts and the requirement is per host.

### Open point 3 — RIPEstat `sourceapp`

Fixed per the task: `flatline-observatory`. Sent as the query parameter `sourceapp=flatline-observatory` on every RIPEstat request the fetcher makes (Requirement 9.6). This is a non-secret, public identifier (no key), consistent with `tech.md`'s "no secrets in the repository" and Requirement 9.12.

## Architecture

```mermaid
flowchart LR
    subgraph packages/adapters
        RA[ripe-atlas adapter]
        IO[ioda adapter]
        RS[ripestat adapter]
        REG[Witness_Registry]
        TYPES[types: Device_Witness, Level_Witness, errors, Skip_Report]
    end
    subgraph scripts
        FETCH[fixtures:fetch]
    end
    subgraph fixtures
        FRA[ripe-atlas/*.json.gz]
        FIO[ioda/*.json]
        FRS[ripestat/*.json]
    end
    FETCH -- writes --> FIO
    FETCH -- writes --> FRS
    FRA -- read by contract tests --> RA
    FIO -- read by contract tests --> IO
    FRS -- read by contract tests --> RS
    RA --> TYPES
    IO --> TYPES
    RS --> TYPES
    REG --> TYPES
    ENGINE[packages/engine] -. reads types + registry .-> TYPES
    ENGINE -. reads registry .-> REG
```

Package boundary rules from `structure.md` apply unchanged: `packages/adapters` never imports from `apps/` or `scripts/`; `scripts/fixtures-fetch` may import adapter *types* for its own validation but does not need to, since the fetcher only writes raw payloads and never parses them with an adapter.

## Module layout

```
packages/adapters/
  package.json
  tsconfig.json
  src/
    types.ts                      Device_Witness, Level_Witness, Adapter_Error,
                                   Adapter_Result, Skip_Report, Zone, Network, etc.
    index.ts                      re-exports: adapters, registry, types
    registry/
      witness-registry.ts         WITNESS_REGISTRY constant + lookup helpers
      witness-registry.test.ts
    ripe-atlas/
      adapter.ts                  parseProbeArchive, parseConnectionLog, combine
      guards.ts                   hand-written type guards for raw JSON shapes
      adapter.test.ts             contract test against fixtures/ripe-atlas/**
      adapter.property.test.ts
    ioda/
      adapter.ts
      guards.ts
      adapter.test.ts             contract test against fixtures/ioda/**
      adapter.property.test.ts
    ripestat/
      adapter.ts
      guards.ts
      adapter.test.ts             contract test against fixtures/ripestat/**
      adapter.property.test.ts

scripts/
  fixtures-fetch/
    run.ts                        entry point behind `npm run fixtures:fetch`
    run.test.ts                   unit tests with a fake fetch, no network
```

`src/index.ts`'s current placeholder (`passthrough`) and `index.test.ts` / `index.property.test.ts` are removed; their content is superseded by the per-witness files above. One folder per witness holds its parser, its own tests (serving as both the "fixtures reference" and the Contract_Test required by `structure.md` and Requirement 2.6), keeping with "A new witness is one adapter folder, its fixtures, a contract test and one entry in the witness registry. Nothing else changes."

`scripts/` is a plain workspace-relative folder (not an npm workspace member — it has no `package.json`), run via `tsx`/`node --import` from the root `fixtures:fetch` script, consistent with there being no existing `scripts/package.json` in the repo today.

## Components and Interfaces

### Shared types (`src/types.ts`)

```ts
export type Zone = string; // ISO 3166-1 alpha-2, upper case

export type Network = number | null;

export interface DeviceRecord {
  deviceId: string;
  zone: Zone;
  network: Network;
  lat: number | null; // null when the source gives no coordinates
  lon: number | null; // null when the source gives no coordinates
  isAnchor: boolean;
}

export interface Population {
  zone: Zone;
  count: number;
  devices: readonly DeviceRecord[];
}

export interface DeviceEvent {
  t: number; // UTC epoch seconds
  deviceId: string;
  zone: Zone;
  network: Network;
  kind: "up" | "down";
}

export interface DeviceWitness {
  kind: "device";
  populations: readonly Population[];
  events: readonly DeviceEvent[];
}

export interface LevelSeries {
  kind: "regular";
  zone: Zone;
  signal: string;
  from: number;
  step: number;
  values: readonly (number | null)[];
}

export interface IrregularPoint {
  t: number;
  value: number;
}

export interface IrregularSeries {
  kind: "irregular";
  zone: Zone;
  signal: string;
  points: readonly IrregularPoint[];
}

export interface LevelWitness {
  kind: "level";
  series: readonly (LevelSeries | IrregularSeries)[];
}

// Named reasons, see per-adapter guards. The ripe-atlas reasons are
// "bad_probe" | "no_country" | "duplicate_device" (probe archive) and
// "bad_record" | "unknown_probe" | "unknown_event" (connection log).
export type SkipReason = string;

export interface SkipReport {
  read: number;
  kept: number;
  skipped: number;
  byReason: Readonly<Record<SkipReason, number>>;
}

export type AdapterErrorCode = "malformed" | "unexpected_shape" | "source_error";

export interface AdapterError {
  code: AdapterErrorCode;
  message: string;
}

export interface AdapterSuccess<W extends DeviceWitness | LevelWitness> {
  ok: true;
  witness: W;
  skipReport: SkipReport;
}

export interface AdapterFailure {
  ok: false;
  error: AdapterError;
}

export type AdapterResult<W extends DeviceWitness | LevelWitness> =
  | AdapterSuccess<W>
  | AdapterFailure;
```

`noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` mean every guard that reads an indexed or optional field narrows explicitly (e.g. `const v = arr[i]; if (v === undefined) { … }`) rather than assuming presence — this is enforced by `tsc -b` in CI (Requirement 1.6), not by a separate lint rule.

### `ripe-atlas` adapter (`src/ripe-atlas/adapter.ts`)

Two entry points, matching the two fixture files and Requirement 5's split between population/records (needs only the probe archive) and events (needs both archive and connection log):

```ts
export function parseProbeArchive(
  input: unknown,
  ctx: { now?: never } // no time dependency; kept for symmetry with other adapters
): AdapterResult<DeviceWitness>; // events always empty here

export function parseConnections(
  connectionsInput: unknown,
  probeArchive: ParsedProbeArchive, // the already-validated result of parseProbeArchive
): AdapterResult<DeviceWitness>; // populations always empty here
```

Behavior:
- `guards.ts` validates the top-level shape (`{ meta, objects: [] }` for probes; a bare array for connections) by hand (Requirement 3.1). A string that is not valid JSON, or JSON cut mid-structure, is `malformed` (Requirement 3.2); a parsed value whose top-level shape does not match (e.g. `objects` missing, or not an array at all) is `unexpected_shape` (Requirement 3.3). There is no top-level `source_error` case for `ripe-atlas` — RIPE's archive format carries no error envelope — so Requirement 3.4 does not apply to this adapter.
- Per-probe: a probe item that fails the shape guard, that is, its `id` is missing or not a number, or a field has the wrong type, is dropped and counted under `bad_probe`. A missing country is `no_country`, not `bad_probe`. Missing coordinates are not a skip at all.
- A probe without `country_code` is dropped and counted under `no_country` (5.3). A probe with a country and no coordinates is kept and counted, with `lat` and `lon` set to `null`, because `reference/METHOD.md` counts probes by country and never looks at coordinates (5.1). A repeated `id` keeps the first occurrence and counts the rest under `duplicate_device` (5.13) — "first" is defined by position in the `objects` array as given, before any sorting.
- `Population.count` for a zone is the number of kept probes in that zone with `status_name === "Connected"` (5.2); `Population.devices` lists every kept probe of that zone regardless of status, each as a `DeviceRecord`.
- A connection record that fails the shape guard is dropped and counted under `bad_record`: `timestamp` or `prb_id` missing or not a number, `event` not a string, or `asn` neither a number nor `null`.
- Per-connection-record: `event: "disconnect"` → `kind: "down"`; `event: "connect"` → `kind: "up"` (5.4). `zone` comes from the matching probe's zone (5.5). `network` is the record's own `asn`, copied through as given — including `null` — and never backfilled from the probe archive (5.6, 5.7). A record naming a probe absent from the archive, or whose probe has no zone, is dropped under `unknown_probe` (5.8). A record with an `event` value other than `"connect"`/`"disconnect"` is dropped under `unknown_event` (5.9).
- The combined event list is sorted by `t` ascending, then `deviceId` ascending, then `kind` (5.10) — a fixed tie-break order so the output of `parseConnections` never depends on input order (also required by Property 2 below).
- Multiple `down` records for the same probe in one window are all kept as separate events (5.11); de-duplication of devices is explicitly the engine's job, not the adapter's.

### `ioda` adapter (`src/ioda/adapter.ts`)

```ts
export function parseSignals(input: unknown, zone: Zone): AdapterResult<LevelWitness>;
```

- Validates `{ data: [...], error }` at the top level; anything else is `unexpected_shape`, non-JSON/truncated text is `malformed` (checked by a wrapper that accepts `string | unknown` per Requirement 2.1's "parsed JSON value (or the text of the payload)").
- `error !== null` at the top level → `AdapterError` with code `source_error` (6.5), returned before any series are read.
- Each item of `data` is either a series object or an array of series objects; both are flattened into one pass (6.2).
- A series is kept only when `values` is an array of numbers and nulls — `nested_values` skip reason when an entry is itself an array or object (6.3) — and when `from` is numeric and `step` is a positive number — `bad_series_header` otherwise (6.4). Kept series map straight to `LevelSeries { kind: "regular", zone, signal: datasource, from, step, values }`, values copied as-is including `null` (6.6), in the input's own order (6.7, also satisfied automatically by not re-sorting). No other response field (`metadata`, `perf`, `copyright`, …) is copied (6.8).
- Datasources not named in the registry (e.g. the observed `mozilla`, `ping-slash24-latency`, `ping-slash24-loss`) are still returned as `LevelSeries` — Requirement 6 places no source-name filter on the adapter — but `WITNESS_REGISTRY` lookups for their `signal` return "absent", never a default Family (4.8).

### `ripestat` adapter (`src/ripestat/adapter.ts`)

```ts
export function parseCountryRoutingStats(input: unknown, zone: Zone): AdapterResult<LevelWitness>;
```

- Validates `{ status, data: { stats: [...] } }`; `status !== "ok"` → `AdapterError` code `source_error` (7.7), checked before iterating `stats`.
- For each `stats` item: `timeline[0].starttime` must exist and parse as a valid ISO date-time, else the whole item is skipped under `bad_timeline` (7.4) — this applies per item, so one bad item does not drop the other two signals' points for that item but does drop all three points for the item itself, since all three counters share the same `t`.
- For an item that passes the timeline check, each of the three counters (`v4_prefixes_ris`, `v6_prefixes_ris`, `asns_ris`) is read independently: value `-1` or `null` → that point is left out of that counter's series under `no_value` (7.3), without affecting the other two counters from the same item.
- Three `IrregularSeries` are always returned (one per signal), each `points` sorted by `t` ascending (7.6) — ascending is already implied by `stats` being chronological, but the adapter sorts explicitly rather than assuming it, so the contract holds even if a future response is not pre-sorted.
- No other response field is copied (7.8).

### `guards.ts` per adapter

Each adapter folder owns one `guards.ts` with hand-written predicates (`isProbeArchive`, `isConnectionRecord`, `isIodaResponse`, `isIodaSeries`, `isRipestatResponse`, `isStatsItem`, …), each a plain `(x: unknown) => x is T` type guard. No schema/validation library is introduced, per Requirement 3.1 and `tech.md`'s "pure functions only" (a validation library would be an unnecessary dependency inside a package meant to stay minimal and portable to the Worker and the browser).

### Witness_Registry (`src/registry/witness-registry.ts`)

```ts
export interface SignalEntry {
  signal: string;
  family: string;
}

export interface RegistryEntry {
  id: "ripe-atlas" | "ioda" | "ripestat";
  kind: "device" | "level";
  signals: readonly SignalEntry[]; // non-empty
  creditLine: string;
  maxAgeSeconds: number;
  storable: boolean;
}

export const WITNESS_REGISTRY: readonly RegistryEntry[] = [
  {
    id: "ripe-atlas",
    kind: "device",
    signals: [{ signal: "ripe-atlas", family: "ripe-atlas-probes" }],
    creditLine: "Data: RIPE Atlas (RIPE NCC)",
    maxAgeSeconds: 900,
    storable: true,
  },
  {
    id: "ioda",
    kind: "level",
    signals: [
      { signal: "ping-slash24", family: "ioda-active-probing" },
      { signal: "bgp", family: "routing" },
      { signal: "merit-nt", family: "ioda-telescope" },
      { signal: "gtr", family: "ioda-search-traffic" },
      { signal: "gtr-norm", family: "ioda-search-traffic" },
    ],
    creditLine: "Data: IODA, Georgia Institute of Technology",
    maxAgeSeconds: 3600,
    storable: false,
  },
  {
    id: "ripestat",
    kind: "level",
    signals: [
      { signal: "v4_prefixes_ris", family: "routing" },
      { signal: "v6_prefixes_ris", family: "routing" },
      { signal: "asns_ris", family: "routing" },
    ],
    creditLine: "Data: RIPEstat (RIPE NCC)",
    maxAgeSeconds: 21600,
    storable: false,
  },
] as const;

export function lookupSignal(
  adapterId: string,
  signal: string,
): SignalEntry | undefined; // undefined, never a default Family (Req 4.8)

export function findEntry(adapterId: string): RegistryEntry | undefined;
```

`bgp` and the three `ripestat` counters all carry `family: "routing"` (4.6), because all four read BGP routing data and must be discounted together by the engine's fusion step when both sources report for the same zone. `gtr` and `gtr-norm` share `"ioda-search-traffic"` since they are the same underlying search-traffic signal at two different normalizations, not independent evidence. `ping-slash24` and `merit-nt` get their own families — active probing and the telescope are architecturally distinct measurement techniques. Adding a fourth witness later means appending one `RegistryEntry` here and nothing else changes (4.10), matching `structure.md`.

### Fixture fetcher (`scripts/fixtures-fetch/run.ts`)

```ts
export interface FetchDeps {
  fetch: typeof globalThis.fetch;
  pause: (ms: number) => Promise<void>;
}

export interface FetchReport {
  downloaded: number;
  skipped: number;
  failed: number;
  failures: readonly { url: string; status: number | string }[];
}

export async function run(deps: FetchDeps): Promise<FetchReport>;
```

- Reads `reference/events.json`, computes each `Event_Window` as `[onset - 5h, onset + 3h)` (9.2), and for each event × country issues:
  - IODA signals request for the window → `fixtures/ioda/<event>/<CC>.json` (9.3)
  - IODA signals requests for `onset - 1w/2w/3w` same-length windows → `<CC>.minus1w.json` / `minus2w.json` / `minus3w.json` (9.4)
  - RIPEstat `country-routing-stats` request with `resolution=5m` and `sourceapp=flatline-observatory` → `fixtures/ripestat/<event>/<CC>.json` (9.5, 9.6, Open point 3)
- Calls `deps.pause(2000)` between two consecutive requests to the same host (Open point 2), tracked per host (`api.ioda.inetintel.cc.gatech.edu` vs `stat.ripe.net`) so the two hosts are paced independently and the required "fixed pause" is honored per Requirement 9.7.
- If the target file already exists, the request is not sent; it is counted as skipped (9.8).
- A failed request (network error or non-2xx) writes nothing, is recorded in `failures` with its URL path and status, and the run continues (9.9).
- At the end, prints `downloaded`, `skipped`, `failed` and exits non-zero if `failed > 0` (9.10).
- Writes only under `fixtures/ioda/` and `fixtures/ripestat/` (9.11); never reads an API key or writes a secret (9.12).
- Takes `fetch` and `pause` as constructor-style arguments and never calls the global `fetch` directly inside `run` (9.14), so `run.test.ts` can pass a fake `fetch` that returns canned responses and a no-op `pause`, asserting on `FetchReport` without any network access (9.15). This spec does not execute `npm run fixtures:fetch` for real (9.16) — the root `package.json` script is updated to invoke `scripts/fixtures-fetch/run.ts` via Node's TypeScript loader, but CI/build never calls it.

### Contract tests

Each adapter's `adapter.test.ts`:
- Iterates its fixture set (`fixtures/ripe-atlas/*/{connections,probes}.json.gz` read with `node:zlib`'s `gunzipSync`; `fixtures/ioda/**/*.json`; `fixtures/ripestat/**/*.json`) (8.1–8.4).
- Asserts, per file: the result is a success; every `zone` is an upper-case alpha-2 code; every time value is `Number.isFinite`; `skipReport.read === skipReport.kept + skipReport.skipped` (8.5).
- `ripe-atlas`: for every event folder, for every country listed for that event in `reference/events.json`, `Population.count` equals `probesConnected` in `reference/expected.json`, and Cuba is zero (8.6); skip counts are asserted present, and `events.length + totalSkipped === connectionRecordsRead` (8.12).
- `ioda`: for every file, at least one returned series has `signal === "ping-slash24"` and at least one has `signal === "bgp"` (8.7).
- If `fixtures/ioda` (or `fixtures/ripestat`) is empty or absent, the suite calls Vitest's `describe.skip`/`it.skip` with a message that names `npm run fixtures:fetch` literally in the skip reason string (8.8, 8.9) — e.g. `it.skip("… run \`npm run fixtures:fetch\` to populate fixtures/ioda", …)`.
- Each adapter's test file also includes hand-built malformed/unexpected-shape/source-error fixtures as inline string literals (not files under `fixtures/`, since these are synthetic edge cases, not recorded payloads) covering: text cut mid-structure, text that is not JSON at all, a parsed value with the wrong top-level shape, and (for `ioda`/`ripestat` only) a source-reported failure — asserting the exact `AdapterError.code` (8.11).
- No test opens a socket; fixtures are read from disk only (8.10).

## Data Models

Already specified in full under **Components and Interfaces → Shared types**. Summary of the shape graph:

```mermaid
classDiagram
    class AdapterResult
    class AdapterSuccess
    class AdapterFailure
    class AdapterError
    class SkipReport
    class DeviceWitness
    class Population
    class DeviceRecord
    class DeviceEvent
    class LevelWitness
    class LevelSeries
    class IrregularSeries
    class IrregularPoint

    AdapterResult <|-- AdapterSuccess
    AdapterResult <|-- AdapterFailure
    AdapterFailure --> AdapterError
    AdapterSuccess --> SkipReport
    AdapterSuccess --> DeviceWitness
    AdapterSuccess --> LevelWitness
    DeviceWitness --> Population
    Population --> DeviceRecord
    DeviceWitness --> DeviceEvent
    LevelWitness --> LevelSeries
    LevelWitness --> IrregularSeries
    IrregularSeries --> IrregularPoint
```

No value in this graph is ever displayed to a user directly: `DeviceRecord.deviceId` only ever reaches the engine's internal counting, never a UI surface or a log line (Requirement 11.1); the `Witness_Registry`'s `creditLine` is the only text meant for display, and it is attached alongside results, not baked into them (11.4).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Robustness on truncated and malformed input

For all valid payloads of each Adapter, and for every prefix of that payload's text (including the empty prefix and any point that lands mid-token), the Adapter SHALL return an `AdapterResult` and throw no exception.

**Validates: Requirements 3.2, 3.6, 10.1**

### Property 2: Connection-log order independence

For all valid RIPE Atlas connection logs, running the adapter on any permutation of the records SHALL produce a deeply equal `AdapterResult` to running it on the original order.

**Validates: Requirements 2.5, 5.10, 10.2**

### Property 3: Event count never exceeds records read

For all RIPE Atlas connection logs, the number of `DeviceEvent`s the adapter returns SHALL be less than or equal to the number of records read, and SHALL equal `read - skipped` from the `SkipReport`.

**Validates: Requirements 5.8, 5.9, 10.3**

### Property 4: Every output zone is a known, valid zone

For all RIPE Atlas probe archives and connection logs, every `zone` appearing in the adapter's `Population`s or `DeviceEvent`s SHALL be an upper-case ISO 3166-1 alpha-2 code, and every `zone` on a `DeviceEvent` SHALL also appear as a zone with a `Population` in the same result.

**Validates: Requirements 1.3, 5.5, 10.4**

### Property 5: Skip accounting is exact

For all generated payloads of each Adapter, the returned `SkipReport` SHALL satisfy `read = kept + skipped`, where `skipped` equals the sum of `byReason` across every named reason.

**Validates: Requirements 3.5, 3.9, 10.5**

### Property 6: IODA series length is preserved

For all `Level_Series` returned by the `ioda` Adapter from a kept source series, the returned `values` array SHALL have the same length as the source series' `values` array.

**Validates: Requirements 6.1, 6.6, 10.6**

### Property 7: RIPEstat series are sorted and clean

For all `Irregular_Series` returned by the `ripestat` Adapter, the `points` SHALL be sorted by `t` ascending, and no point's `value` SHALL be `-1` or `null`.

**Validates: Requirements 7.3, 7.6, 10.7**

### Property 8: Idempotence

For all generated payloads of each Adapter, applying the Adapter twice to the same input (same payload, same context) SHALL produce deeply equal `AdapterResult`s.

**Validates: Requirements 2.5, 10.8**

### Property 9: Error results carry no partial witness data

For all generated payloads that cause an Adapter to return an `AdapterError` (any code), the result SHALL contain no `Device_Event`, no `Population` and no `Level_Series`/`Irregular_Series` — i.e. the failure branch is a pure `AdapterFailure` with no witness payload attached.

**Validates: Requirements 3.7, 3.8**

### Redundancy check across properties

The prework above lists the full pass over every acceptance criterion in Requirement 10 plus the cross-cutting criteria from Requirements 1–7 that Requirement 10 exercises. Properties 2 and 8 both start from "apply the adapter to related inputs and compare results," but they are not redundant: Property 2 is about *permutation invariance* of the connection log specifically (a confluence property tied to the sort contract in 5.10), while Property 8 is about *re-running the exact same input twice* (an idempotence property tied to purity in 2.5) — collapsing them would hide a bug where the adapter is order-independent but not deterministic (e.g. relies on object key iteration order affecting a `Map`), or vice versa. Property 3 and Property 5 overlap partially (`skipped` appears in both), but Property 3 is RIPE-Atlas-specific and ties skip count to the *event* count relationship unique to that adapter (5.8/5.9), while Property 5 is the general `read = kept + skipped` invariant that must hold for *every* adapter (3.9) — kept separate because Property 5 generalizes across all three adapters and Property 3 encodes an additional RIPE-Atlas-only relationship Property 5 does not state. No further consolidation was found: each property exercises a distinct combination of adapter and contract-level guarantee from Requirement 10.

## Error Handling

- **Parse-time failures** (`malformed`, `unexpected_shape`, `source_error`) short-circuit before any witness data is built — guards run first, and the adapter function returns immediately on the first failing guard. This keeps Property 9 true by construction: the success and failure branches are disjoint union members (`AdapterSuccess` vs `AdapterFailure`), so a failure value is never able to carry a `witness` field.
- **Per-record failures** (`bad_probe`, `no_country`, `duplicate_device`, `bad_record`, `unknown_probe`, `unknown_event`, `nested_values`, `bad_series_header`, `no_value`, `bad_timeline`) never abort the adapter; they increment `SkipReport.byReason[reason]` and the record is simply excluded from the output, per Requirement 3.5.
- **No adapter throws.** Every guard and every parsing step is written to return `undefined`/a tagged failure rather than throw; the one place an exception could originate — `JSON.parse` on malformed text, or `Date.parse` on a bad `starttime` — is wrapped in a `try`/`catch` that converts the exception into the matching `Adapter_Error` or skip reason (3.2, 3.6, 7.4's `bad_timeline` case for an unparseable `starttime`).
- **Fetcher failures** are data, not exceptions: a failed HTTP request is captured as a `{ url, status }` entry in `FetchReport.failures` and the loop continues (9.9); only the process's final exit code (non-zero when any failure occurred) signals failure to the shell (9.10).

## Testing Strategy

**Unit tests** (`adapter.test.ts` per witness, `witness-registry.test.ts`, `run.test.ts` for the fetcher):
- Contract tests against every fixture file, per Requirement 8 (see Components and Interfaces → Contract tests above for the exact assertions).
- One example each per adapter for: malformed text, truncated JSON, unexpected top-level shape, and (`ioda`/`ripestat` only) a source-reported error — asserting the exact `AdapterError.code` (8.11).
- Registry unit tests: every required `id` is present exactly once; `ripe-atlas.storable === true` and `ioda.storable === ripestat.storable === false`; the exact credit lines from Requirement 4.3; `lookupSignal` returns `undefined` for an unknown signal rather than a default Family (4.8); every `maxAgeSeconds` is a positive integer (4.9).
- Fetcher unit tests with a fake `fetch`: covers download-success, skip-when-file-exists, failure-is-recorded-and-continues, and the non-zero exit code on any failure (9.15), entirely without touching the network per Requirement 9.16.

**Property tests** (`*.property.test.ts` per witness, fast-check, minimum 100 runs per property, per Requirement 10.9/10.10):

Generators needed: random valid RIPE Atlas probe archives and connection logs (with controllable fractions of missing countries, duplicate ids, bad `event` values, null/non-null `asn`); random valid IODA responses (random series counts, nested vs flat `data`, numeric vs non-numeric headers, `error` null vs set); random valid RIPEstat responses (random `stats` arrays with controllable `-1`/null counters and bad timelines); and a text-truncation generator that takes any of the above serialized payloads and returns every prefix, for Property 1.

Each property test is tagged:

```ts
// Feature: witness-adapters, Property 1: For all valid payloads of each Adapter, and for every
// prefix of that payload's text, the Adapter SHALL return an AdapterResult and throw no exception.
test.prop([...], { numRuns: 100 })("…", (...) => { ... });
```

Requirement 10.11 ("the task list SHALL give each Property_Test its own optional task") is carried into the tasks document in the next phase, not here.

**What is explicitly NOT property-tested**: the fixture fetcher's HTTP orchestration (network I/O, mocked rather than generated — Requirement 9.15's fake-`fetch` unit tests cover it) and the Witness_Registry's static table (a fixed, small, hand-authored constant — example-based assertions are the right tool, per the "simple CRUD/configuration" exclusion in the property-based-testing guidance).
