# Bugfix Design

## Overview

Six bugs of the first real live run, fixed in `scripts/live/`, `packages/catalog-types/src/` (type and validator of `grid`) and `apps/worker/src/`. The engine, the adapters and the settings are not touched. The fixes make the live code read the shapes the sources really answer; tests use invented values in those shapes and never fetch anything. No IODA or RIPEstat value appears in any test, fixture or doc: IODA and RIPEstat test values are built from invented numbers only.

## Glossary

- **Bug condition C(X)**: the input triggers one of the six defects.
- **F**: the live code before the fix. **F'**: after the fix.
- **Storable witness**: registry entry with `storable: true` (RIPE Atlas, energy-charts, Red Eléctrica).
- **Engine reference**: `sameDayBaseline(points, t, OBSERVATORY_WINDOW, settings)` from `@flatline/engine`.
- **Reshape**: a pure function that turns the JSON:API reply of Red Eléctrica into the recorded demand file shape.

## Bug Details

### Bug Condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type LiveRunInput (source replies, BuildInput, origin answer, request)
  OUTPUT: boolean

  RETURN leakNumberIsNotData(X)             // date, time, colour, CSS, or a storable witness number
      OR X.reeReply IS JSONAPI              // unreshaped, and window sent in UTC
      OR X.atlasProbe HAS geometry          // coordinates dropped
      OR X.energyChartsStatus IN {400, 404} // on public_power
      OR X.gridZone HAS latestDemand        // reference is not the engine's
      OR X.originAnswer IN {silent, 404}
      OR X.request.method = OPTIONS         // on /mcp, /live/*, /api/*, /lite*
END FUNCTION
```

### Property: Fix Checking

```pascal
FOR ALL X WHERE isBugCondition(X) DO
  result <- liveReading'(X)
  ASSERT result satisfies 2.1 to 2.11 AND no_crash(result)
END FOR
```

### Property: Preservation Checking

```pascal
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT liveReading(X) = liveReading'(X)
END FOR
```

### Counterexamples

- Restricted values [2053, 1.75, 7381] against a file with `generatedAt: "2053-01-02T03:04:05Z"` and `<style>p{font-size:1.75rem;color:#5B7381}</style>`: F finds all three, F' finds none.
- `start_date` for `now = 1796269310`: F gives `2026-12-02T19:40`, F' gives `2026-12-02T20:40`.
- A probe `{ geometry: { type: "Point", coordinates: [11.5, 48.1] } }`: F gives no position, F' gives longitude 11.5, latitude 48.1.
- Origin answering 404 on `/api/v1/line/XX.txt`: F answers 503, F' answers 404.

## Hypothesized Root Cause

1. `numbersIn` in `scripts/live/no-raw.ts` reads every digit run of the whole text. `restrictedValues` never compares with the values a storable witness gave. The property test draws doubles only.
2. `sources-grid.ts` stores the REE reply unreshaped and sends UTC times. `to-state-sources.ts` has one note for "answered, nothing read" and "no payload".
3. `sources-atlas.ts` and `testkit.ts` agree on fields (`latitude`, `longitude`) that the live endpoint does not have.
4. `http.ts` turns every non-2xx into a failure.
5. `to-state-grid.ts` uses the first 54 bins as reference instead of the engine's baseline at the bin of the latest demand.
6. `proxy.ts` passes no signal and maps every non-2xx to null. `index.ts` has no preflight. `mcp/handler.ts` answers 405 to `OPTIONS`.

## Expected Behavior

See requirements 2.1 to 2.11. Preserved behavior: 3.1 to 3.7.

## Correctness Properties

Property 1: Fix Checking, leak check. For restricted values that appear only inside dates, times, hex colours or `<style>` blocks, `findRestricted` returns null; for the same values written as data in JSON, HTML text or a line, it returns the path of the file.

**Validates: Requirements 2.1, 3.1**

Property 2: Fix Checking, restricted set. For any `BuildInput`, `restrictedValues` holds no value that a non-IODA level, a device `n`, a silent count, `n` minus the silent count, or their per-family-and-bin sums over zones also has. With IODA levels {41234, 3017, 51234.5}, a `grid` level 41234 and a device `n` 3017, the result is exactly [51234.5].

**Validates: Requirements 2.2, 3.2**

Property 3: Fix Checking, Red Eléctrica. For any invented JSON:API reply in the real shape, the reshape parses with `parseDemand`, its `real` points are at the UTC instants of the datetimes, `lastUpdate` is unaltered; for any other shape the reshape returns its input.

**Validates: Requirements 2.3, 2.5, 3.3**

Property 4: Fix Checking, Madrid time. `madridWallClock(epoch)` is `YYYY-MM-DDTHH:MM` of `Europe/Madrid`: `2026-12-02T19:40Z` gives `2026-12-02T20:40`, `2026-07-02T19:40Z` gives `2026-07-02T21:40`.

**Validates: Requirements 2.4**

Property 5: Fix Checking, atlas geometry. A probe with `geometry.type = "Point"` gets `longitude = coordinates[0]` and `latitude = coordinates[1]`; any other geometry gives no position.

**Validates: Requirements 2.6**

Property 6: Fix Checking, absent zones. A 400 or 404 for `public_power` fills `absent` with the exact reason and leaves `note` unchanged; any other status stays in `note`.

**Validates: Requirements 2.7, 3.4**

Property 7: Fix Checking, grid reference. With `t` the bin of the latest non-null demand, `reference` equals the median of the non-null demand values in `[t − 5 h, t − 30 min)` when there are at least `sameDayMinBins` of them and the median is not 0, else null. `reference.observedAt` equals `demand.observedAt`. `ratio` is demand over reference when present, else null. A given absent reason becomes the no-feed `note`.

**Validates: Requirements 2.8, 3.5**

Property 8: Fix Checking, Worker. An origin 404 gives 404 and a 502 gives 503. Every origin request carries an `AbortSignal`; an abort gives 503. `OPTIONS` on `/mcp`, `/api/v1/state.json` and `/lite` gives 204 with the four headers.

**Validates: Requirements 2.9, 2.10, 2.11**

Property 9: Preservation Checking. `GET /mcp` stays 405, other methods on the files stay 405, a 200 origin answer is unchanged, and the existing properties of `no-raw`, `to-state` and the Worker pass unchanged, apart from the two that the spec says disagree.

**Validates: Requirements 3.1, 3.3, 3.5, 3.6, 3.7**

## Fix Implementation

### Leak check (`scripts/live/no-raw.ts`)

- `numbersIn` first applies a list of regular expressions that replace non-figure text with a space: `<style>…</style>` (case-insensitive, dotall), ISO date with optional time and zone (with `T` or a space), bare time `HH:MM[:SS]`, `#` followed by 3 to 8 hex digits. Then it extracts the digit runs as before.
- `restrictedValues` also collects the "stored" set: level values of non-IODA families, and for device observations `n`, `k` and `n − k`, plus the sum of each over all zones for the same family and bin. It returns the IODA values not in that set. `distinctive` is unchanged.
- Keep the file within the repository's size habits (split a helper into `no-raw-stored.ts` if it passes 150 lines).

### Source replies (`scripts/live/`)

- New pure file `ree-reshape.ts`: `reshapeRee(reply: unknown): unknown` and `madridWallClock(epoch: number): string` (`Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", hourCycle: "h23", … })`, parts joined as `YYYY-MM-DDTHH:MM`). Parsing of `datetime` uses `Date.parse`, which honours the offset.
- `http.ts`: `Collector.take(deps, url, path, label, options?)`, where `options` holds an optional `reshape(body) => unknown` and an optional `absentStatuses` list with a `reasonFor(status)` text. `getJson` returns the status on failure (`{ ok: false, reason, status? }`). `SourceResult` gains `absent?: Readonly<Record<string, string>>`. A status in `absentStatuses` fills `absent[label]` and does not count as an answer or a failure.
- `sources-grid.ts`: the REE URL uses `madridWallClock`; REE `take` passes `reshapeRee`; the energy-charts `public_power` takes pass `absentStatuses: [400, 404]` with the reason `energy-charts has no data for this zone (HTTP <status>).` Frequency stays a plain take.
- `sources-atlas.ts`: position from `geometry`.
- `testkit.ts`: probes in the real shape (`geometry: { type: "Point", coordinates: [longitude, latitude] }`).
- `to-state-sources.ts`: the "answered but the engine got nothing" case gets the note "It answered, but its reply could not be read." The "No payload in this snapshot." text stays only for a source that gave no answer.
- The credit line of REE and the `sourceId` of `grid` facts follow from the read series and the registry; a test checks the REE case.

### Grid reference (`scripts/live/to-state-grid.ts`, `to-state.ts`, `packages/catalog-types/src/`)

- `gridOf` takes the zone's absent reason (optional) and the settings. It builds the demand series as points `{ t, value }`, finds `t` of the latest non-null value, and calls `sameDayBaseline(points, t, OBSERVATORY_WINDOW, settings)`. A `no_baseline`, `baseline_too_short`, or median 0 gives `reference`, `ratio` and `baseline` null.
- `GridZone.reference` and `GridZone.ratio` are `Fact | null` in `state-types.ts`; `validate-state.ts` (`gridZone`) accepts null for those two only. `docs/API.md` is regenerated by `npm run live:docs`.
- `REFERENCE_BINS` and `scripts/live/stats.ts` are removed. `to-state.ts` stays at 150 lines or fewer, so the new logic lives in `to-state-grid.ts` or a new helper file.

### Worker (`apps/worker/src/`)

- `env.ts`: `export const ORIGIN_TIMEOUT_MS = 8000`, the preflight headers, and `NOT_FOUND = "There is no such file in the live reading."`.
- `proxy.ts`: `openOrigin` passes `signal: AbortSignal.timeout(ORIGIN_TIMEOUT_MS)` and returns `{ kind: "ok", res } | { kind: "not_found" } | { kind: "unavailable" }`. `proxy` answers 404 with the plain sentence for `not_found`, 503 otherwise. `readOrigin` still returns null for both.
- `index.ts`: `OPTIONS` on `/mcp` or a proxied path returns the 204 preflight before routing; every other path is unchanged. `mcp/handler.ts` keeps 405 for methods other than `POST` (and `OPTIONS`, which `index.ts` answers first).

## Testing Strategy

- `scripts/live/no-raw.property.test.ts`: add the three properties of the spec; the existing properties pass unchanged.
- New `scripts/live/live-replies.test.ts`: Madrid time, request URL, reshape and `parseDemand`, unknown shape rejected, `Collector` absent and note, whole snapshot with at least one beacon cell.
- `scripts/live/to-state.property.test.ts`: Property 7.
- New `apps/worker/src/origin.test.ts`; update `index.property.test.ts` (the origin fails with a 500) and `mcp/handler.property.test.ts` (`OPTIONS` leaves the 405 list).
- Final: `npm run -s typecheck`, `npm run -s lint`, `npm test`. `scripts/mcp-docs.test.ts` fails before this spec on any machine without the git-ignored IODA and RIPEstat fixtures; it is named, not fixed.
- Test values are invented. A search of the changed tests and docs confirms that no IODA or RIPEstat value appears.
