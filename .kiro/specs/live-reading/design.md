# Design Document

## Overview

The live reading reuses `buildBundle` (`scripts/build-catalog/bundle.ts`): observations and `now` in, a `ReplayBundle` of `kind` "live" out. A new `scripts/live/` tree assembles that input from the network, writes plain files under `live-out/`, and does nothing the catalogue builder does not already do once per bundle. `apps/worker` stops being a stub: it serves the built site, proxies `live-out/` paths to an `Origin`, and answers an `/mcp` endpoint. `apps/web/src/data/loaders.ts` gets two more loaders. No page changes.

Everything that varies with `now` or with fetched observations is a pure function with both as arguments. Only `scripts/live/main.ts` touches the clock, the network and the file system.

## Architecture

```mermaid
flowchart LR
  subgraph Snapshot["scripts/live/ (npm run live:snapshot)"]
    A[fetch via scripts/fixtures-fetch style fetchers] --> B[to-build-input.ts]
    B --> C["buildBundle (scripts/build-catalog/bundle.ts)"]
    C --> D[to-state.ts]
    D --> E[lines.ts via packages/compact]
    D --> F[lite-pages.ts]
    C --> G[no-raw check]
  end
  D --> H[live-out/live/state.json, api/v1/state.json]
  E --> I[live-out/api/v1/line/*.txt]
  F --> J[live-out/lite/*.html]
  H & I & J --> K[branch 'live', pushed by .github/workflows/live-reading.yml]
  K --> L[Origin: GitHub Pages or raw.githubusercontent of branch live]
  L --> M["apps/worker (flatline-observatory)"]
  M -->|"/live/*, /api/*, /lite*"| L
  M -->|everything else| N[built apps/web site, SPA fallback]
  M -->|"POST /mcp"| O[mcp/outage-lab style hand-written JSON-RPC]
```

The Workflow (Requirement 9) runs the Snapshot on a schedule and pushes `live-out/` as the sole commit of branch `live`. The Worker's `LIVE_ORIGIN` points at that branch's static host. This keeps the Worker free of storage, cron and secrets (Requirement 7.5): it is a thin proxy and a static-asset server.

## Components and Interfaces

All files stay at or under 150 lines (Requirement 11.3). Test files sit next to the code.

### `scripts/live/`

| File | Job |
| --- | --- |
| `fetch-window.ts` | Builds the time window `[now - 96*300, now)`; pure. |
| `watch-list.ts` | Reads and validates `zones.json`: at most 30 zones, else `{ ok: false, error }` naming the limit (Requirement 1.4, 1.5). Pure given the parsed JSON. |
| `fetch-sources.ts` | One function per source family (RIPE Atlas, IODA, RIPEstat, Sensor.Community, WSPR, energy-charts, Red Eléctrica), each `(deps, zones, window) => Promise<SourceResult>`. Mirrors the fetcher shape of `scripts/fixtures-fetch/run.ts`: caller passes `fetch` and `timeoutMs`; a source that times out returns `{ ok: false, missing: true, lastSeenAt }` instead of throwing. Adds no endpoint not listed in `docs/SOURCES.md`. |
| `to-observations.ts` | Pure: `SourceResult[]` → `Observation[]` / `HeartbeatReport[]` per zone and bin, using `packages/adapters` parsers. No network, no clock. |
| `to-build-input.ts` | Pure: assembles `BuildInput` (same shape `scripts/build-catalog/types.ts` defines) with `kind: "live"`, `id` derived from `now`, `missingWitnesses` from the failed `SourceResult`s, `account` fixed to `no-precise-source` (a live reading has no verified account). |
| `no-reading.ts` | Pure: for a zone whose only supporting families are all in `missingWitnesses`, overrides its reported state to `No_Reading` rather than passing through the engine's "none" (Requirement 3.4). |
| `to-state.ts` | Pure: `(Built<ReplayBundle>, sources, now) => StateFile` (the `reading`, `zones`, `grid`, `devices`, `sources` parts). |
| `lines.ts` | Pure: `StateFile` zone → long and short Answer_Lines via `encodeLine` from `packages/compact`. |
| `lite-pages.ts` | Pure: `StateFile` → `{ index: string, pages: Record<Zone, string> }`, inline HTML (Requirement 6). |
| `no-raw.ts` | Pure: scans the write set (`StateFile` + line files + lite pages, serialised) for any value tagged `Restricted_Value` in a small registry table; returns the offending path if found. Reuses the approach of the catalogue's own no-raw check (`scripts/build-catalog/no-raw.property.test.ts`). |
| `write-reading.ts` | The only file that touches `fs`: writes the six paths under `live-out/`, given already-computed strings. |
| `main.ts` | Wires `now = Date.now()/1000`, real `fetch`, the Watch_List file, and calls the pure chain, then `write-reading.ts`. The only file that reads the clock. |

`package.json` gets one line: `"live:snapshot": "node scripts/live/main.ts"`.

### Data flow contract

```
now, zones.json ──▶ fetch-sources ──▶ to-observations ──▶ to-build-input ──▶ buildBundle
                                                                                   │
                                                              ┌────────────────────┘
                                                              ▼
                                                 to-state ──▶ StateFile
                                                   │
                     ┌─────────────────────────────┼─────────────────────────────┐
                     ▼                              ▼                             ▼
                  lines.ts                     lite-pages.ts                 (state.json itself)
```

`buildBundle` is unchanged; it already accepts any `kind` the catalog-types `BundleKind` union allows (Requirement 2 extends that union to include `"live"`).

### `packages/catalog-types` changes (Requirement 2, 10.1)

- `BundleKind` becomes `"recorded" | "simulation" | "live"`. ("recorded" replaces the design-time name "simulated" used in the requirement text; the codebase's existing kind strings are `"recorded"` and `"simulation"`, so "live" slots in as a third.)
- A `LiveMark` is added to `ReplayBundle` as an optional, validator-enforced field: `readonly liveMark?: true`. `validateReplayBundle` rejects when `kind === "live"` and `liveMark !== true`, or `verifiedAccount.verdict !== "no-precise-source"`, or `assumedOnsetUtc` is set to a real value (the "live" `VerifiedAccount` uses the existing `no-precise-source` shape with `assumedOnsetUtc` set to the Last_Bin's ISO string, satisfying the existing required field without claiming a real onset). It rejects when `kind !== "live"` and `liveMark` is present.
- `StateFile` and its validator are added to `packages/catalog-types/src/types.ts` / `validate.ts` and exported from `index.ts`, following the existing `ReplayBundle`/`CatalogIndex` pattern (Requirement 10.1).

### `apps/worker` (Requirement 7)

Replaces the stub. One `fetch(request, env)` handler:

1. If `url.pathname` starts with `/live/`, `/api/` or `/lite`: if `env.LIVE_ORIGIN` is empty, answer 503 with one sentence. Otherwise `fetch(env.LIVE_ORIGIN + pathname)`; on throw or non-2xx, answer 503 with one sentence; on success, return the body with `content-type` from the origin response (or inferred from extension) and `access-control-allow-origin: *`, and a 60 s `cache-control`.
2. Else if `url.pathname === "/mcp"`: route to the hand-written JSON-RPC handler (below). Non-POST methods get 405.
3. Else: serve the static asset binding (Wrangler's `[site]`/assets build of `apps/web`'s `dist/`), falling back to `index.html` for unknown paths (SPA fallback).

No Durable Object, no D1, no cron trigger, no secret: only the `LIVE_ORIGIN` variable (Requirement 7.5). Tests call the exported `fetch` function directly with a fake `env.LIVE_ORIGIN` and a stubbed global `fetch`; `wrangler` itself is never invoked by the test suite (Requirement 7.6), matching the existing `apps/worker/src/index.test.ts` pattern.

### MCP endpoint (Requirement 8)

**Research finding**: `@modelcontextprotocol/sdk` (version 1.32.2, already a dependency of `mcp/outage-lab`) ships `StreamableHTTPServerTransport` (`server/streamableHttp.js`) and a Web-standard variant `server/webStandardStreamableHttp.js`, built on Node's `http` module types and Node-specific stream handling respectively. Cloudflare Workers run on the `workerd` runtime: no Node `http` server, and the transports construct session state and SSE machinery the free-plan Worker does not need (no sessions, Requirement 8.1). `mcp/outage-lab/src/main.ts` only ever uses `StdioServerTransport`, never one of the HTTP transports, which confirms the project has not exercised the SDK's HTTP path in a Worker. Given the hard 10 ms CPU budget and the requirement to keep no session, the design hand-writes the three methods rather than pulling in the SDK's HTTP transport:

- `scripts/live/` is not involved here; this lives in `apps/worker/src/mcp/`.
- `apps/worker/src/mcp/handler.ts`: parses one JSON-RPC request body, dispatches on `method`:
  - `initialize` → returns `protocolVersion: "2025-11-25"` (the `LATEST_PROTOCOL_VERSION` constant the installed SDK exports, confirmed by reading `@modelcontextprotocol/sdk`'s `types.js`), `capabilities: { tools: {} }`, server info.
  - `tools/list` → returns the five tool descriptors (name, description, JSON Schema input) for `list_zones`, `get_zone`, `get_line`, `list_blackouts`, `get_scoreboard`.
  - `tools/call` → dispatches by tool name to `apps/worker/src/mcp/tools.ts`, each tool reading only the already-fetched `StateFile`/line files/catalogue index/scoreboard JSON (same proxy fetch as the path-based routes) and returning the reading time plus a staleness flag (`age > Stale_Age`) in every result (Requirement 8.4).
- No session id, no SSE: every POST is answered in one response body, matching Requirement 8.1's "keep no session". GET/PUT/etc. to `/mcp` get 405.
- `docs/API.md` states the hand-written choice and why (Requirement 8.2, 8.7).

### `packages/compact` usage

`encodeLine`/`decodeLine` are used as-is; `scripts/live/lines.ts` builds the `LineFields` from a `StateFile` zone entry and an `Origin` of `"live"` (the package's existing `Origin` union already includes it). No change to `packages/compact`.

### `apps/web/src/data/loaders.ts` (Requirement 10.2)

Two more exports, built on the existing `load()` helper and `FetchLike`:

```ts
export const LIVE_STATE_URL = "/live/state.json";
export const API_STATE_URL = "/api/v1/state.json";
export type LoadStateResult =
  | { readonly ok: true; readonly value: StateFile }
  | { readonly ok: false; readonly status: LoadFailure | "absent" | "stale"; readonly reason: string };

export const loadLiveState = (fetchImpl: FetchLike, now: number): Promise<LoadStateResult> => ...
export const loadApiState = (fetchImpl: FetchLike, now: number): Promise<LoadStateResult> => ...
```

Both call `load(url, fetchImpl, validateStateFile)`, then compare `now - value.reading.generatedAt` against the `Stale_Age` (45 min) and remap `{ ok: true }` to `{ ok: false, status: "stale" }` when stale, and a 404 `LoadFailure` of `"missing"` to `status: "absent"` (Requirement 10.2's explicit "absent" / "stale" results). No existing export, page or component changes (Requirement 10.3).

## Data Models

### `StateFile` (new, in `packages/catalog-types`)

```ts
interface StateFile {
  readonly reading: {
    readonly generatedAt: string;            // ISO 8601, equal to Now
    readonly window: { readonly start: Bin; readonly end: Bin };
    readonly staleAgeSeconds: 2700;           // 45 minutes
    readonly zonesWatched: number;
    readonly zonesByLevel: Readonly<Record<Level, number>>;
    readonly zonesNoReading: number;
  };
  readonly zones: Readonly<Record<Zone, StateZone>>;
  readonly grid: Readonly<Record<Zone, GridZone | { readonly noOperatorFeed: true }>>;
  readonly devices: Readonly<Record<FamilyId, DeviceFamily>>;
  readonly sources: Readonly<Record<string, SourceStatus>>;
}

interface StateZone {
  readonly name: string;
  readonly level: Level | "no_reading";
  readonly probability: Fact;                 // no interval, per science.md
  readonly kind: { readonly value: Kind; readonly statistic: number; readonly threshold: number } | null;
  readonly darkShare: Fact;
  readonly darkShareInterval: IntervalFact;
  readonly since: Bin | null;
  readonly supportingBlocks: readonly BlockId[];
  readonly missingWitnesses: readonly string[];
  readonly line: string;                      // long Answer_Line
}

interface GridZone {
  readonly demand: Fact;
  readonly reference: Fact;
  readonly ratio: number;
  readonly seriesLast8h: readonly WitnessSeriesPoint[];
}

interface DeviceFamily {
  readonly worldwide: { readonly reported: number; readonly expected: number };
  readonly byZone: Readonly<Record<Zone, { readonly reported: number; readonly expected: number }>>;
  readonly reportingShareLast8h: Readonly<Record<Zone, readonly number[]>>;
}

interface SourceStatus {
  readonly lastObservationAt: Bin | string | null;
  readonly answeredThisSnapshot: boolean;
  readonly creditLine: string;                 // verbatim from docs/SOURCES.md
}
```

`Level` gains no new member in the engine; `"no_reading"` is a `StateZone`-only overlay the Snapshot applies (Requirement 3.4), never written by the engine itself.

### `BuildInput` for a live run

Unchanged shape from `scripts/build-catalog/types.ts`. The Snapshot sets `kind: "live"`, `binCount: 96`, derives `start` from `now` aligned down to the Last_Bin, and sets `account` to the `no-precise-source` `VerifiedAccount` with `assumedOnsetUtc` set to the Last_Bin's ISO time (there is no assumed onset for a live reading; this field is required by the existing type and is overloaded as "the window end", matching how the catalogue already treats `no-precise-source` entries).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Window is 96 bins of 300 s ending at the Last_Bin

For any `now`, the window the Snapshot builds has `binCount === 96`, `end - start === 96 * 300`, and `end` is the last multiple of 300 not greater than `now`.

**Validates: Requirements 1.1**

### Property 2: Watch_List size gate

For any list of zone identifiers, loading it as the Watch_List succeeds and is used as-is when its length is at most 30, and fails with an error naming "30" when its length exceeds 30.

**Validates: Requirements 1.4, 1.5**

### Property 3: Live mark is exactly the live kind

For any `ReplayBundle`-shaped value and any mutation that adds or removes a `liveMark`, sets or clears `verifiedAccount.verdict`, or changes `kind`, the validator accepts the bundle if and only if `kind === "live"` is exactly matched by `liveMark === true` and `verifiedAccount.verdict === "no-precise-source"`.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

### Property 4: Missing witnesses never produce a normal reading

For any set of zones and any subset of their supporting witnesses marked missing, the Snapshot writes a Reading that names every missing witness with its last-seen time, and every zone whose supporting witnesses are a subset of the missing set is reported as `No_Reading`, never as a normal ("none") level.

**Validates: Requirements 3.2, 3.4, 3.5**

### Property 5: Line file round trip

For any `StateZone` produced for a reading, encoding its fields into an Answer_Line (long or short) with `packages/compact`'s `encodeLine` and then decoding that line with `decodeLine` yields a level, kind and figures that match the `StateZone`'s own level, kind and figures.

**Validates: Requirements 4.4**

### Property 6: State file zone entries are a lossless, well-typed projection

For any `ZoneResult` and set of missing witnesses used to build a reading, the corresponding `StateZone` entry carries that zone's name, level, probability, kind (with its two figures when not `null`), dark share with its interval, the bin at which the current level began (or `null`), the supporting blocks, the missing witnesses, and a line that decodes per Property 5.

**Validates: Requirements 5.2**

### Property 7: Grid part always resolves one of two explicit shapes

For any zone, with or without a configured demand adapter, the `grid` part contains either a `GridZone` with demand, reference, ratio and an eight-hour series, or the explicit `{ noOperatorFeed: true }` marker — never an absent key and never a value that is neither shape.

**Validates: Requirements 5.3**

### Property 8: Device counts aggregate consistently

For any set of per-zone device reports for a family, the worldwide reported and expected counts in the `devices` part equal the sum of the per-zone reported and expected counts across every zone in the Watch_List.

**Validates: Requirements 5.4**

### Property 9: No restricted value ever reaches a written file

For any reading built from a mix of redistributable and non-redistributable (Restricted_Value) source payloads, none of the written files' serialised content contains a Restricted_Value; only derived figures computed from it may appear.

**Validates: Requirements 5.7, 5.8**

### Property 10: Lite pages are bounded, script-free, and complete

For any reading with between 1 and 30 zones, every produced lite page is smaller than 15,000 bytes, contains no `<script` substring and no `http://` or `https://` substring, and `lite/index.html` names every zone in the reading, with zones above "none" level listed before the rest.

**Validates: Requirements 6.1, 6.3, 6.4, 6.8**

### Property 11: Lite page fields are present and correctly worded

For any `StateZone`, its rendered `lite/<ZONE>.html` page's text contains the level word (or "no reading" when the zone's level is `No_Reading`), the probability, the dark share, the since-when bin, the witnesses, the reading time in UTC, the exact staleness sentence, and the zone's long line.

**Validates: Requirements 6.2, 6.5, 6.7**

### Property 12: Worker proxy forwards matching paths and fails closed

For any request path that starts with `/live/`, `/api/` or `/lite`, and any outcome of the (mocked) Origin fetch, the Worker's handler forwards to `${LIVE_ORIGIN}${path}` and returns the origin's body with a 60 s cache directive and `access-control-allow-origin: *` when the fetch succeeds, and returns a plain-sentence 503 when `LIVE_ORIGIN` is empty or the fetch throws or answers a non-2xx status.

**Validates: Requirements 7.3, 7.4**

### Property 13: MCP endpoint rejects non-POST methods

For any HTTP method other than POST sent to the MCP_Endpoint, the response status is 405.

**Validates: Requirements 8.1**

### Property 14: MCP results always carry reading time and staleness

For any tool result returned by the MCP_Endpoint and any simulated "now", the result includes the reading's `generatedAt` and a staleness flag that is true if and only if `now - generatedAt` exceeds the Stale_Age (45 minutes).

**Validates: Requirements 8.4**

### Property 15: MCP zone tools return exactly the file content

For any reading and any zone in it, `get_zone` returns a value equal to that zone's `StateFile` entry, and `get_line` (long or short) returns a string equal to the corresponding `Line_File` content.

**Validates: Requirements 8.6**

### Property 16: StateFile validator accept/reject matches its shape

For any value, the `StateFile` validator accepts it if and only if it has the `reading`, `zones`, `grid`, `devices` and `sources` parts each shaped as specified; any single missing or mistyped required field causes rejection naming that field.

**Validates: Requirements 10.1**

### Property 17: Live-state loaders classify every fetch outcome

For any fetch outcome — a 404, a network failure, a payload whose `generatedAt` is older than the Stale_Age, and a fresh valid payload — `loadLiveState` and `loadApiState` return, respectively, `"absent"`, `"unreachable"`, `"stale"`, or `{ ok: true, value }`, and never any other combination.

**Validates: Requirements 10.2**

## Error Handling

- **Source timeout or failure** (`fetch-sources.ts`): caught per source, turned into `{ ok: false, missing: true, lastSeenAt }`. Never thrown past `main.ts`. The Snapshot still writes a Reading (Requirement 3.2); only the affected witness's zones lose that witness's evidence, surfaced as `missingWitnesses` and, where total, as `No_Reading`.
- **Watch_List too large** (`watch-list.ts`): a pure `{ ok: false, error }` result; `main.ts` prints the error and exits non-zero without writing any file, so a stale `live-out/` is never half-overwritten.
- **buildBundle failure** (invalid `BuildInput`, e.g. bad `binStride`): propagated as `main.ts` printing `Built.error` and exiting non-zero, matching the catalogue builder's own `main.ts` behaviour.
- **Restricted value detected** (`no-raw.ts`): treated as a hard failure, not a warning — `main.ts` exits non-zero and writes nothing, since a partially-written Reading could still leak the value through a previous deploy.
- **Worker origin failure**: caught in the `fetch` handler, answered as 503 with one plain sentence; never a thrown error that becomes Cloudflare's generic error page.
- **MCP malformed request body**: answered as a JSON-RPC error object (`ErrorCode.InvalidRequest` or `ParseError`), never a 500; the connection is not kept open.
- **Loader stale/absent/unreachable**: `apps/web`'s two new loaders turn every failure mode into one of the four explicit `LoadStateResult` variants; no loader throws.

## Testing Strategy

**Property tests** (fast-check, ≥100 iterations each, tagged `Feature: live-reading, Property N: <text>`) cover the 17 properties above. They live next to the pure modules they exercise:

- `scripts/live/fetch-window.property.test.ts` — Property 1
- `scripts/live/watch-list.property.test.ts` — Property 2
- `packages/catalog-types/src/validate.property.test.ts` (extended) — Property 3, 16
- `scripts/live/no-reading.property.test.ts` — Property 4
- `scripts/live/lines.property.test.ts` — Property 5
- `scripts/live/to-state.property.test.ts` — Property 6, 7, 8
- `scripts/live/no-raw.property.test.ts` — Property 9
- `scripts/live/lite-pages.property.test.ts` — Property 10, 11
- `apps/worker/src/index.property.test.ts` (extended, fake Origin fetch) — Property 12
- `apps/worker/src/mcp/handler.property.test.ts` — Property 13, 14, 15
- `apps/web/src/data/loaders.property.test.ts` (extended, fake fetch) — Property 17

**Unit/example tests** cover the non-property criteria: fixed Reading file paths (4.1), `.gitignore`/`package.json` entries (4.2, 4.3), the `sources` part against the finite real registry with verbatim credit lines (5.5), the meta-refresh tag when enabled (6.6), `wrangler.toml` naming and SPA fallback (7.1, 7.2), the five MCP tool names and the hand-written `initialize`/`tools/list`/`tools/call` JSON-RPC shapes (8.2, 8.3), and `docs/API.md` examples (5.10, 8.7).

**Structural/review checks** (not automated tests) cover the architectural constraints: no `Date.now()` outside `main.ts` (1.2), no endpoint beyond `docs/SOURCES.md` (3.1), no cross-Snapshot caching (3.3), Worker free-plan budget and absence of bindings (7.5), no SDK/wrangler invocation in tests (7.6), MCP calling no model and storing nothing (8.5), CI schedule and branch permissions (9.1–9.3), unchanged `apps/web` pages (10.3), unchanged `packages/engine`/`adapters`/`compact`/`reference`/`validation`/`catalog`/settings (11.2), the 150-line file cap (11.3), and no other company's product name (11.4). These are enforced by code review and the existing `scripts/scratch-files.test.ts`-style repo checks, not by PBT.
