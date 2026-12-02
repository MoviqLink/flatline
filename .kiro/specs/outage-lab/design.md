# Design Document

## Overview

Outage Lab is a Model Context Protocol (MCP) server, in the new workspace `mcp/outage-lab`, that gives the Kiro agent six read-only tools over the repository's own recorded data: `list_events`, `list_witnesses`, `window`, `target`, `compare` and `scoreboard`. It never touches the network and never writes outside `.cache/` (and writes nothing at all in normal operation). A companion Kiro power, `power/add-a-witness`, packages the witness-builder procedure as a skill with its own `mcp.json` pointing at Outage Lab.

Two consumers do not exist yet at the time this spec is implemented: `packages/engine`'s statistics export (needed by `compare`) and `validation/scoreboard.json` (needed by `scoreboard`). Both tools are designed so that their absence is a normal, documented answer (`status: "not-built-yet"`), detected at call time rather than assumed at startup, so Outage Lab keeps working today and automatically picks up both once the engine and the validation script are wired up — with no code change to Outage Lab itself.

A housekeeping fix — `.cache/` must be ignored by `npm run lint` — ships first, independent of the server.

## Architecture

```
mcp/outage-lab/
  package.json            workspace member, no build step (Node 24 type stripping)
  tsconfig.json            extends tsconfig.base.json, included in root tsconfig.json references
  src/
    server.ts              McpServer wiring: registers the six tools, starts StdioServerTransport
    main.ts                 CLI entry: `new Server(...).connect(new StdioServerTransport())`, run by `npm run mcp`
    repo-root.ts            resolves the repository root (walks up from import.meta.url to the dir containing root package.json)
    diagnostics.ts           thin wrapper over `console.error` for startup/diagnostic text (Requirement 2.7)
    events.ts                loads and caches reference/events.json, exposes typed Event[]
    registry-view.ts        re-exports WITNESS_REGISTRY / findEntry from @flatline/adapters, adds fixtures-present lookup
    fixtures.ts              path helpers + existsSync checks for every fixture shape in fixtures/README.md
    week.ts                  Week_Offset → file suffix (`""`, `.minus1w`, `.minus2w`, `.minus3w`) and Window start shift
    bin.ts                   five-minute Bin generation, reduction of raw payloads into per-Bin counts/values
    window-tool.ts           `window` handler: validation → fixture read → Bin reduction → Fact envelope
    target-tool.ts           `target` handler: reference/*.json lookup + METHOD.md section extraction
    compare-tool.ts          `compare` handler: dynamic import of @flatline/engine, Not_Built_Yet detection, diff/tolerance/pass
    scoreboard-tool.ts       `scoreboard` handler: validation/scoreboard.json existence check, `headline` pass-through or top-level key list
    schemas.ts               Zod (or equivalent) argument schemas for all six tools, one per tool
    errors.ts                ToolError type and message builders (Requirement 9)
    method-sections.ts       parses reference/METHOD.md into named sections once, cached
    *.test.ts                per-module unit/example tests
    *.property.test.ts       fast-check properties (Correctness Properties below)
    test-support/
      harness.ts              connects an in-memory MCP Client+Server pair for tests
      fixture-repo.ts         builds a temp copy of the repo tree with selected fixture folders removed, for the fixtures-absent and engine/scoreboard-absent scenarios
```

Rules carried over from `structure.md`: Outage Lab is a consumer, not a producer, of `packages/engine` and `packages/adapters`. It imports `@flatline/adapters` for `WITNESS_REGISTRY`/`findEntry` (Requirement 3.5) and dynamically imports `@flatline/engine` only inside `compare-tool.ts` (Requirement 7.6 — no static import, and no import at all from `apps/` or `scripts/`).

### Why dynamic import, not a static one

`packages/engine` exists today and exports only `identity()` (`packages/engine/src/index.ts`). A static `import { engineStatisticsFor } from "@flatline/engine"` would fail to compile or resolve the moment this spec is implemented, long before the engine spec adds the export. A dynamic `import("@flatline/engine")` at call time, together with a property check on the resulting module object, lets Outage Lab ship and pass `npm run typecheck` now, and silently light up once the engine spec lands — with no change to Outage Lab's code.

## The exact engine export `compare` needs

`compare-tool.ts` looks for exactly this shape:

- **Module path**: `@flatline/engine` (resolves to `packages/engine/dist/index.js` through the workspace's `exports` map; dynamic import uses the package specifier, never a relative `dist` path, so the lookup survives a `tsc -b` rebuild).
- **Export name**: `engineStatisticsFor`
- **Signature**: `function engineStatisticsFor(eventId: string, statistic: string): EngineStatisticValue | undefined`, where
  ```ts
  type EngineStatisticValue =
    | { kind: "number"; value: number }
    | { kind: "count" | "windowStart" | "list"; value: number | string | readonly unknown[] };
  ```
  `undefined` means "the engine computes this event but has no value for this statistic" (Requirement 7.5, `status: "no-engine-value"`), distinct from the export not existing at all (Requirement 7.4, `status: "not-built-yet"`).

This name and signature are a contract that the (separate, out-of-scope) detection-engine spec must satisfy; Outage Lab does not define or export it. Should the detection-engine spec choose a different name, only `compare-tool.ts`'s lookup needs to change — nothing else in this design depends on the exact name beyond this one file.

### Not-built-yet detection for `compare`

```ts
async function loadEngineStatistics(): Promise<
  | { ok: true; fn: (eventId: string, statistic: string) => EngineStatisticValue | undefined }
  | { ok: false }
> {
  let mod: Record<string, unknown>;
  try {
    mod = (await import("@flatline/engine")) as Record<string, unknown>;
  } catch {
    return { ok: false }; // package not built / not resolvable yet
  }
  const fn = mod.engineStatisticsFor;
  return typeof fn === "function" ? { ok: true, fn: fn as typeof fn & Function } : { ok: false };
}
```

When `loadEngineStatistics()` returns `{ ok: false }`, `compare` replies:

```json
{ "status": "not-built-yet", "reason": "packages/engine exports no engineStatisticsFor yet." }
```

with `isError` left `false` — this is a normal answer (Requirement 7.4), not a protocol error. The `import()` is wrapped in try/catch because a package with no build output yet (no `dist/index.js`) throws `ERR_MODULE_NOT_FOUND` at import time; that is caught and folded into the same `not-built-yet` path as "the export is missing", so the agent sees one consistent status regardless of which half of the engine is unfinished.

## The exact file `scoreboard` reads

- **Path**: `validation/scoreboard.json`, resolved relative to the repository root (`repo-root.ts`), read with `fs.readFileSync` + `JSON.parse`, never written by Outage Lab (Requirement 8.5).
- **A rule instead of a shape**: the shape of the file belongs to the detection-engine spec and is not final, so Outage Lab declares no field of it. After `JSON.parse`, the handler applies this rule in order:
  1. The file does not exist: `{ status: "not-built-yet", reason }`.
  2. The top-level value is an object with a `headline` key: `{ status: "ok", headline }`, where `headline` is the value of that key passed through unchanged.
  3. The top-level value is an object without a `headline` key: `{ status: "no-headline", keys }`, where `keys` is `Object.keys` of the top-level object. This is a normal answer with `isError` left `false`.
- The handler never reads, names or validates any field inside `headline` or elsewhere in the file.

### Not-built-yet detection for `scoreboard`

```ts
if (!existsSync(scoreboardPath)) {
  return { status: "not-built-yet", reason: "validation/scoreboard.json has not been generated yet." };
}
```

A plain `existsSync` check, run first and unconditionally, before any parse attempt. If the file exists but `JSON.parse` throws, or the top-level value is not an object, that is Requirement 8.4's error path (`isError: true`, naming `validation/scoreboard.json` and the reason), kept separate from "not built yet" because the file's existence is itself the signal of intent to provide a scoreboard. A missing `headline` key is not an error: it is the `no-headline` answer of Requirement 8.2.

Both `not-built-yet` answers use the same literal `status` value and the same reply shape (`{ status, reason }` with no `isError`) so the agent, and the tests, treat the convention uniformly across `compare` and `scoreboard`.

## Components and Interfaces

### Tool schemas (Requirement 9.1, 9.6)

Each tool validates its raw JSON-RPC arguments against a schema before any file read. Schemas live in `schemas.ts`, one object per tool:

```ts
const windowArgs = z.object({
  event: z.string(),
  zone: z.string(),
  witness: z.string(),
  weekOffset: z.number().int().min(0).max(3).default(0),
  firstBin: z.number().int().min(0).optional(),
  binCount: z.number().int().min(1).max(96).optional(),
});
```

A schema failure (wrong type, missing required field, out-of-range `weekOffset`, `binCount` over 96) is caught centrally in the tool's registration wrapper and turned into a `ToolError` before the handler body runs, satisfying "validate before reading any file" without each handler re-checking types.

`errors.ts` builds the required message shapes:

```ts
export function invalidEventId(got: string, valid: readonly string[]): ToolError;
export function invalidWitnessId(got: string, valid: readonly string[]): ToolError;
export function invalidZone(got: string, valid: readonly string[]): ToolError;
export function invalidWeekOffset(got: unknown): ToolError; // "must be an integer from 0 to 3"
export function invalidArgument(name: string, reason: string): ToolError; // wrong type / missing
export function tooManyBins(requested: number): ToolError; // "limit is 96, N requested"
export function corruptFixture(relativePath: string, reason: string): ToolError;
```

Every `ToolError` becomes an MCP tool result with `isError: true` and a single text content block; the server process itself never exits (Requirement 9.8). `relativePath` is always computed relative to the repository root — `corruptFixture` and every other error path run paths through a `toRepoRelative()` helper so no local absolute path is ever interpolated into a message (Requirement 9.9).

### `window` reduction pipeline (Requirement 4)

1. Validate args (schema) → resolve `Event`, `RegistryEntry`, `Zone` against `events.ts` / `registry-view.ts`; unknown ids become the Requirement 9.2/9.3/9.4 errors.
2. `week.ts` turns `weekOffset` into a file suffix and shifts the nominal Window `[onset - 5h, onset + 3h)` by `weekOffset × 7 days`.
3. `bin.ts` lays out 96 five-minute Bins over that 8-hour Window (`onset − 5h` to `onset + 3h` is exactly 480 minutes = 96 bins), then slices `[firstBin, firstBin + binCount)` when the caller supplies both, clamped so the slice never exceeds the 96-bin ceiling — if the caller asks for more than fits (`firstBin + binCount > 96` beyond what's available, or `binCount` itself already rejected by the schema at >96), the handler returns `tooManyBins(requested)` naming both 96 and the number asked for.
4. The matching fixture is read (`ripe-atlas` → `connections`/`probes`; `energy-charts`/`ree` → their JSON; `sensor-community`/`wspr` → `sensors`/`reports` or `receivers`/`reports`; `ioda`/`ripestat` → per-`<CC>` JSON, gated by Requirement 5).
5. **Device/heartbeat kinds** (`ripe-atlas`, `sensor-community`, `wspr`): a device is counted once per Window even if it disconnects or stops reporting several times — `bin.ts` tracks per-device last-seen state across the whole Window before binning, not per-Bin independently, so "a probe that disconnects several times in one Window counts once" holds by construction (Requirement 4.10, mirrors `reference/METHOD.md`'s probe statistic and the heartbeat statistic's `reportingBefore`/`reportingAfter` device sets). Each Bin answer carries `{ expected, reporting, silent }`.
6. **Level kind** (`ioda`, `ripestat`, `energy-charts`, `ree`): one `{ value: number | null }` per Bin; a Bin with no published point in the source series is `null`, never `0` (Requirement 4.6, 4.7 — `bin.ts` only ever writes a number into a Bin when a source record covers it, defaulting every Bin slot to `null` first).
7. The handler strips `deviceId`, `rx`/call sign, `lat`/`lon` from every returned Bin — only `Computed_Figure`s leave `window-tool.ts` (Requirement 4.11; call signs are a receiver's stable id under `privacy.md`'s one exception, but `window`'s job is aggregate Bin counts, not a device listing, so the exception does not apply here and no identifier of any kind is echoed back).
8. The Fact envelope (`sourceId`, `unit`, `observedAt`, `retrievedAt`, `certainty: "measured"`, the registry's `creditLine` verbatim) is attached once, outside the per-Bin loop (Requirement 4.9).

### `target` section extraction (Requirement 6)

`method-sections.ts` splits `reference/METHOD.md` once on `^## ` headings into `{ title, body }` records, cached for the process lifetime (the file is static and read-only — Requirement 6.7 forbids writing it, not re-reading it). `target-tool.ts` looks up the Event across `expected.json`, `iberia-witnesses.json` and `earlier-weeks.json`, attaches `certainty: "reference"` and the originating file name to every value, states `Tolerance` per value (`0` for counts/window starts/lists, `0.02` for ratios — the same classification `compare` uses, factored into a shared `toleranceFor(fieldName)` helper so the two tools can never disagree), and filters to one statistic when the caller supplies a name. An unknown event or statistic yields `status: "no-reference"` plus the full list of valid event ids and statistic names drawn from the same loaded files (Requirement 6.6).

### Non-storable witness gate (Requirement 5)

`fixtures.ts` exposes `fixturesPresent(witnessId, eventId, zone): boolean` for `ioda` and `ripestat` (checked against `fixtures/ioda/<event>/<CC>.json` / `fixtures/ripestat/<event>/<CC>.json`, matching what `.gitignore` actually keeps — just `README.md` when a real event's files are absent). `window-tool.ts` calls this before attempting to read a non-storable witness's fixture; on `false` it returns `{ status: "fixtures-absent", hint: "run npm run fixtures:fetch" }` rather than a file-not-found error. The same helper backs `list_witnesses`' per-witness `fixtures: "present" | "absent"` flag (Requirement 3.4).

## Data Models

```ts
// Shared envelope attached to every value the server returns that came from a witness.
interface Fact<V> {
  value: V;
  unit: string;
  sourceId: RegistryEntry["id"];
  observedAt: string; // ISO 8601, start of the Window
  retrievedAt: string; // ISO 8601, fixture file mtime or process start — never Date.now() inside packages/engine, but Outage Lab is outside that purity boundary
  certainty: "measured" | "reference" | "inferred";
  creditLine: string;
}

interface BinDevice {
  startUtc: number; // epoch seconds
  startIso: string;
  expected: number;
  reporting: number;
  silent: number;
}

interface BinLevel {
  startUtc: number;
  startIso: string;
  value: number | null;
}

interface WindowAnswer {
  event: string;
  zone: string;
  witness: string;
  weekOffset: number;
  kind: "device" | "heartbeat" | "level";
  bins: readonly (BinDevice | BinLevel)[];
  fact: Omit<Fact<null>, "value">; // envelope fields, value omitted (per-bin values carry it)
}

type NotBuiltYet = { status: "not-built-yet"; reason: string };
type FixturesAbsent = { status: "fixtures-absent"; hint: string };
type NoReference = { status: "no-reference"; events: readonly string[]; statistics: readonly string[] };
type NoEngineValue = { status: "no-engine-value" };

interface CompareAnswer {
  event: string;
  statistic: string;
  engineValue: number | string | readonly unknown[];
  targetValue: number | string | readonly unknown[];
  absoluteDifference: number | null; // null for list/window-start equality checks
  tolerance: number;
  pass: boolean;
}
```

`ToolError`:

```ts
interface ToolError {
  isError: true;
  content: [{ type: "text"; text: string }];
}
```

## Error Handling

- Every handler is wrapped by a single `registerTool` helper in `server.ts` that: validates args against the tool's schema, catches any thrown exception from the handler body, and converts both into a `ToolError` result — the process is never allowed to exit and no exception crosses the MCP transport boundary (Requirement 9.8, and the "no tool call ever throws" property below).
- Corrupt or unexpectedly-shaped fixture/reference files are caught at the point of `JSON.parse` / shape-check and turned into `corruptFixture(relativePath, reason)` (Requirement 9.7).
- `Not_Built_Yet` and `fixtures-absent` and `no-reference` and `no-engine-value` are **not** `ToolError`s — they are ordinary successful tool results (`isError` absent or `false`) with a `status` field, because they describe a normal, expected state of the repository, not a malformed call (Requirements 4.4 is the exception: "more than 96 bins requested" is caller error, hence a real `ToolError`).

## `mcp/outage-lab` as an npm workspace

`package.json`:

```json
{
  "name": "@flatline/outage-lab",
  "private": true,
  "type": "module",
  "dependencies": {
    "@flatline/adapters": "*",
    "@modelcontextprotocol/sdk": "^1"
  }
}
```

Root `package.json` gains `"mcp/outage-lab"` in `workspaces` and a script `"mcp": "node mcp/outage-lab/src/main.ts"` — the same native-type-stripping pattern as `"fixtures:fetch": "node scripts/fixtures-fetch/main.ts"` (Requirement 2.3). `tsconfig.json` (root) gets a new `{ "path": "mcp/outage-lab" }` reference so `npm run typecheck` covers it; `mcp/outage-lab/tsconfig.json` extends `tsconfig.base.json` the same way `packages/adapters/tsconfig.json` does, with a project reference to `packages/adapters`.

## `.cache/` lint housekeeping (Requirement 1)

- `eslint.config.ts`: add `".cache/**"` to the existing top-level `ignores` array (next to `reference/**`, `fixtures/**`, etc.).
- `.prettierignore`: add a `.cache/` line (next to the existing `reference/`, `fixtures/`, `catalog/`, `validation/`, `.kiro/` lines — currently the file only lists `node_modules`, `dist`, `coverage`, `reference`, `fixtures`, `catalog`, `validation`, `.kiro`, `package-lock.json`; `.cache` is conspicuously the one gitignored generated folder missing from both lists today).
- Test (new, e.g. `scripts/lint-ignores-cache.test.ts`, run under the root Vitest config which already includes `scripts/**/*.test.ts`): writes a deliberately non-conforming file (bad formatting, an ESLint violation) under `.cache/lint-ignore-check/`, runs `eslint` and `prettier --check` scoped to that file via `execFileSync`, asserts exit code `0` for both, then removes the file (and the directory it created) in a `finally` block so the check is self-cleaning regardless of pass/fail (Requirement 1.5).
- This task ships first, before any Outage Lab code (Requirement 1.6), precisely because Outage Lab's own `.cache/hooks/` and any transient files it might produce during manual testing must never be able to fail CI.

## `power/add-a-witness` layout (Requirement 12)

```
power/add-a-witness/
  plugin.json                  { "name": "add-a-witness", "keywords": ["witness","adapter","data source","fixtures","registry"], ... }
  mcp.json                      points at Outage Lab (see "MCP settings" below — same shape, scoped to the power)
  skills/
    add-a-witness/
      SKILL.md                  front matter: name + description ("Use when adding a new witness/data source to Flatline"); body mirrors .kiro/agents/witness-builder.md's ordered steps
      reference.md               (or similarly named reference file inside the skill folder) — the three payload shapes (device, level, heartbeat): input form and the Observation each produces; and the AdapterErrorCode list (malformed, unexpected_shape, source_error) with what each means
```

`SKILL.md`'s steps, in the exact order Requirement 12.5 requires: (1) read the terms and the `docs/SOURCES.md` row before any code; (2) record and reduce a fixture; (3) write a parser with guards that never throw; (4) add a registry entry with family, maximum age and storable flag; (5) write the contract test and the properties; (6) run validation. It explicitly tells the agent to stop and report when the source has no `docs/SOURCES.md` row (12.6), to use Outage Lab's `window`, `target` and `compare` tools to check the adapter against recorded evidence (12.7), that nothing beyond one adapter folder/fixtures/contract test/registry entry changes (12.8), never to invent a payload and call it recorded (12.9), and to end with `npm run lint`, `npm run typecheck`, `npm test` and a report of failures (12.10). No product name or logo of another company appears anywhere in the power (12.13); everything is English (12.14).

The power's `mcp.json` and `SKILL.md` content are static files written once by this implementation — they are not generated from a running server, unlike the `docs/KIRO.md` "MCP" section's examples (Requirement 11.4 applies only to that section, not to the power).

## Testing Strategy

### In-memory transport (Requirement 10.1)

`test-support/harness.ts` builds a `Client` and `Server` pair wired together with the SDK's `InMemoryTransport.createLinkedPair()` (or equivalent), so every test — including the fast-check properties — exercises the real MCP request/response path (argument serialization, schema validation, tool dispatch) rather than calling handler functions directly. A second harness variant, `test-support/fixture-repo.ts`, points the server's repo-root resolution at a temporary directory that is a filtered copy of the real tree (fixtures for one non-storable witness removed, or `packages/engine`/`validation/scoreboard.json` absent) to exercise the `fixtures-absent` and `not-built-yet` paths deterministically and independently of the real repository's current build state (Requirement 10.4).

### One example per tool (Requirement 10.2)

- `list_events`: call with no args, assert the `iberia` entry appears with its onset, countries, and that fixture presence is reported for `ripe-atlas` (present) correctly.
- `list_witnesses`: assert all seven registry ids appear, and `ioda`/`ripestat` carry the fixtures flag matching the real `fixtures/ioda/iberia` / `fixtures/ripestat/iberia` presence.
- `window`: `{ event: "iberia", zone: "ES", witness: "ripe-atlas", weekOffset: 0 }` against the committed `connections.json.gz`/`probes.json.gz`, cross-checked loosely against `reference/expected.json`'s `iberia`/`ES` `peakDisconnected20min`/`probesConnected` figures.
- `target`: `{ event: "iberia" }`, assert the `ES` and `PT` zone blocks from `expected.json` come back with `certainty: "reference"` and a `METHOD.md` section title.
- `compare`: `{ event: "iberia", statistic: "peakShare" }` against the real (unbuilt) engine — asserts `status: "not-built-yet"`.
- `scoreboard`: against the real (unbuilt) `validation/scoreboard.json` — asserts `status: "not-built-yet"`.

### Not-built-yet and fixtures-absent coverage (Requirement 10.3, 10.4)

Both `compare` and `scoreboard`'s real-repository calls above already cover `not-built-yet` as it stands today. `fixtures-absent` is exercised with the filtered-repo harness: a `window` call for `ioda`/`ES` against a repo-root copy with `fixtures/ioda/` reduced to just `README.md`.

### Property reflection

From the prework, the testable-as-property criteria cluster into:

- **4.2 + 4.4 + 10.6** (bin-count ceiling, both the "never more than 96" invariant and the "reject >96 with a message naming both numbers" error path) are two sides of one property: for any requested `(firstBin, binCount)`, the answer either carries a bounded slice of at most 96 bins, or is the Requirement-4.4 error — these are combined into a single property with two assertions rather than two separate properties, since testing one without the other leaves half the behavior unchecked.
- **4.11 and 9.9** (no device identifiers / no raw payload identifiers, and no local absolute paths) are both instances of "the answer never leaks a string it should not contain" and are kept separate because they scan for different forbidden content (device/call-sign/coordinate fields vs. filesystem paths) and apply to different tools' answers (window-only vs. every tool).
- **9.1–9.6 field-specific messages** collapse, per Requirement 10.5, into one property: no tool call throws or rejects, for any event/zone/witness text and any argument shape — the specific message wording for each invalid-argument kind is pinned by the one-example-per-tool tests above, not re-verified by the property, since the property only needs to confirm the call always resolves to a result.
- **7.1–7.3** (difference computation, tolerance comparison, and the stricter equality rule for counts/window-starts/lists) are one property over the `(engineValue, targetValue, tolerance, valueKind)` space, since 7.3 is simply 7.2 specialized to `tolerance === 0`, already implied by the general rule once the tolerance table is derived from `valueKind` rather than hand-set per test.

Three fast-check properties are kept, matching Requirement 10.5–10.7 exactly:

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: No tool call ever throws or rejects

For any of the six tool names and any arguments constructed from arbitrary strings, integers and booleans (including malformed event ids, witness ids, zones and week offsets), calling that tool through the in-memory MCP transport SHALL return a tool result — synchronously resolved, never thrown, never an unhandled rejection — whose `isError` flag is `true` for invalid arguments and `false` (or absent) for valid ones.

**Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.8, 10.5**

### Property 2: A `window` answer never exceeds 96 bins, and an over-limit request is rejected by name

For any event, zone and witness that resolve to a valid Window, and any requested `firstBin` and `binCount`: if `binCount` is at most 96, the returned `bins` array SHALL have length at most 96 and at most `binCount`; if `binCount` exceeds 96, the tool SHALL return an error whose message states both the limit `96` and the requested `binCount`.

**Validates: Requirements 4.2, 4.3, 4.4, 10.6**

### Property 3: `compare`'s `pass` flag agrees exactly with the tolerance rule

For any engine value, target value and tolerance, where the value kind is one of `number`, `count`, `windowStart` or `list`: `compare`'s `pass` flag SHALL be `true` if and only if, for a `number`, the absolute difference between engine and target is less than or equal to the stated tolerance, and for `count`, `windowStart` or `list`, the two values are exactly equal.

**Validates: Requirements 7.1, 7.2, 7.3, 10.7**

### Testing balance

Unit/example tests cover: the one-example-per-tool scenarios above, the `.cache/` lint check, `fixtures-absent` and the malformed-scoreboard-file error path, the power's static-file checks (Requirement 13), and every specific error-message wording (Requirement 9.2–9.7, pinned to exact strings). Property tests cover only the three universal rules above, each run at a minimum of 100 iterations, tagged `Feature: outage-lab, Property N: <text>` in the `*.property.test.ts` files, and run with no network access (fast-check generators draw only strings/numbers/booleans, never hit a URL — Requirement 10.8). `npm test`'s existing root Vitest config already globs `mcp/*/src/**/*.test.ts`-shaped paths once `mcp/outage-lab` is added to its `include` list (alongside `packages/*/src/**/*.test.ts`), satisfying Requirement 10.9.

## `.kiro/settings/mcp.json` contents to print at the end

Outage Lab's implementation never writes this file (Requirement 11.5 — the agent has no permission to write it). The final report of the implementing task prints, verbatim, the exact JSON the maintainer must create at `.kiro/settings/mcp.json` to start Outage Lab with `npm run mcp`:

```json
{
  "mcpServers": {
    "outage-lab": {
      "command": "npm",
      "args": ["run", "mcp"],
      "disabled": false
    }
  }
}
```
