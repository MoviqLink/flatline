# Design Document: Observatory Map

## Overview

The observatory map is the static front end of Flatline, built in `apps/web` with Vite and React, and rendered with MapLibre GL JS over a build-time country-shape file. It computes no statistic itself. Every figure a reader sees — a probability, a dark share, a level, a kind, a credit line — is read, unchanged, from one of four generated inputs:

- a **Replay_Bundle** (`catalog/<event>.json`), produced by the `replay-catalog` spec from the engine and the reference data,
- the **Catalog_Index** (`catalog/index.json`), also from `replay-catalog`,
- the **Scoreboard_File** (`validation/scoreboard.json`), produced by the `detection-engine` spec,
- the **Witness_Registry**, a typed constant from the `witness-adapters` package.

This spec covers five pages (`/`, `/replay`, `/replay/<event>`, `/scoreboard`, `/sources`), the map, the beacon view, the replay theatre, the Figure component, and their tests. `replay-catalog` does not exist yet; this design states the exact shapes it must produce. This version makes **no request to any third party**: IODA and RIPEstat reads, and the owner-API trace machinery that used to serve them, are out of scope for this spec entirely — a `WitnessSeries` either carries its points or it does not, and when it does not, the panel shows a fixed line and a link, never a fetch.

## Architecture

```mermaid
flowchart TB
    subgraph Build time
        WA[world-atlas] --> CONV[apps/web build step: country-shapes conversion]
        CONV --> GEOJSON[apps/web/public/countries.geo.json]
        CAT[catalog/*.json] -. copied .-> OUT[build output]
        SB[validation/scoreboard.json] -. copied .-> OUT
    end
    subgraph Browser, apps/web
        ROUTER[Router] --> HOME[/ Home/]
        ROUTER --> RLIST[/replay catalogue/]
        ROUTER --> THEATRE[/replay/event Theatre/]
        ROUTER --> SCORE[/scoreboard/]
        ROUTER --> SRC[/sources/]
        THEATRE --> LOADER[Bundle loader]
        LOADER --> VALIDATE["validateReplayBundle (packages/catalog-types)"]
        VALIDATE --> LOADER
        LOADER --> CTX[BundleContext]
        CTX --> MAP[Map]
        CTX --> RAIL[Rail]
        CTX --> PANEL[Right panel]
        CTX --> TIMEBAR[Time bar]
        PANEL --> FIG[Figure component]
        RAIL --> FIG
        MAP -.lazy chunk.-> MAPCHUNK[maplibre-gl chunk]
    end
```

There is no node in this diagram reaching an external origin. The engine (`packages/engine`) and the adapters (`packages/adapters`) are read only as the source of the `ZoneResult`, `Fact` and `Headline` **types** (type-only imports, Requirement 5.11). No runtime code of `packages/engine`, `detection-engine`'s files, or anything under `scripts/` is touched by this spec; the Observatory_App only reads their JSON output, and this design makes no change to any of them.

### Why a shared types module, and where it lives

Requirement 5.1 asks for one module that both `apps/web` and the future `replay-catalog` generator import, holding `ReplayBundle`, `CatalogIndex` and the Scoreboard `headline` reader, and Requirement 5.4-5.9 asks for a validator that runs before any bundle is used. `structure.md` already names the package:

```
packages/catalog-types  types of the replay bundle, the catalogue index and the scoreboard headline (shared by apps/web and the replay catalogue)
```

**Decision — shared types and validator location:** `packages/catalog-types`, a tiny, dependency-free package (its only runtime code is the pure validators below) containing `types.ts` (the shapes in Data Models) and `validate.ts` (`validateReplayBundle`, `validateCatalogIndex`, each `(input: unknown) => { ok: true; value: T } | { ok: false; path: string }`, mirroring the engine's own `EngineResult` shape so the Observatory_App's error branches read the same way everywhere). Both `apps/web` and `replay-catalog` take a normal workspace dependency on it, the same pattern as `@flatline/engine` and `@flatline/adapters`. This package re-exports `ZoneResult`, `Fact`, `Unit`, `Certainty`, `Zone`, `Bin`, `FamilyId` as type-only re-exports from `@flatline/engine`, so a consumer of `@flatline/catalog-types` never needs a second import for the engine types it embeds.

`replay-catalog` must produce exactly these types, and its own test suite should run `validateReplayBundle`/`validateCatalogIndex` against its generated output before writing a file, so a shape drift is caught in that spec's tests, not in the browser. `apps/web` never defines its own copy of the validator and never re-checks a field the validator already checked.

```ts
// packages/catalog-types/src/validate.ts
export function validateReplayBundle(input: unknown): { ok: true; value: ReplayBundle } | { ok: false; path: string };
export function validateCatalogIndex(input: unknown): { ok: true; value: CatalogIndex } | { ok: false; path: string };
```

`structure.md` needs no change: it already lists `packages/catalog-types` with this description. No steering edit is required for this decision.

```ts
// packages/catalog-types/src/types.ts  (consumed by apps/web and replay-catalog)
import type { Zone, Bin, FamilyId, ZoneResult, Fact, Certainty, Unit } from "@flatline/engine";
export type { Zone, Bin, FamilyId, ZoneResult, Fact, Certainty, Unit };

export type BundleKind = "recorded" | "simulation";

export interface VerifiedAccount {
  readonly verdict: "match" | "differs" | "no-precise-source";
  readonly sourceGrade: "official" | "press" | "encyclopedia" | null; // null only when verdict is no-precise-source
  readonly sourceUrl: string | null;
  readonly quote: string | null;
  readonly localTime: string | null;
  readonly verifiedOnsetUtc: string | null;   // ISO 8601; null when verdict is no-precise-source
  readonly assumedOnsetUtc: string;           // ISO 8601; always present
}

export interface BeaconCell {
  readonly cellId: string;        // stable key: grid cell x "/" y at the cell's own resolution
  readonly family: FamilyId;
  readonly lat: number;           // centre of the cell, never a device position
  readonly lon: number;           // centre of the cell, never a device position
  readonly cellSizeKm: number;    // >= 100; the Bundle_Validator rejects a cell below that
  readonly count: number;         // devices in this cell and bin
  readonly zone: Zone | null;     // null when the cell spans no single registered Zone
}

export interface WitnessSeriesPoint {
  readonly t: Bin;
  readonly value: number | null;  // null = source did not publish (never zero); Requirement 15.2
}

export interface WitnessSeries {
  readonly family: FamilyId;
  readonly unit: Unit;
  readonly points: readonly WitnessSeriesPoint[];   // the fused/derived series; always present
  readonly rawPoints: readonly WitnessSeriesPoint[] | null;  // null when the bundle does not carry the raw series
  readonly sourceId: readonly string[];
  readonly observedAt: Bin | string;   // stated once for the whole Series, per Requirement 15.1
  readonly retrievedAt: Bin | string;  // stated once for the whole Series
  readonly certainty: Certainty;       // stated once for the whole Series
  readonly creditLine: string;
  readonly ownerUrl: string;           // link shown next to "Raw series not stored here"
}

```ts
export interface FamilyCounterBin {
  readonly expected: Fact | null;   // devices expected; absent (not zero) when the bundle has no Fact for it
  readonly silent: Fact | null;     // devices silent; absent (not zero) when the bundle has no Fact for it
}

export interface ReplayBundle {
  readonly id: string;
  readonly kind: BundleKind;
  readonly name: string;                 // Test_Bundle carries "test data" marker here; validator rejects "blackout"/"power outage"
  readonly zones: readonly Zone[];
  readonly zoneTimeZones: Readonly<Record<Zone, string>>;  // one IANA zone name per Zone, Requirement 5.6
  readonly timeZone: string;             // the event's own IANA zone (Decision 4), e.g. "Europe/Madrid"
  readonly bins: readonly Bin[];          // ascending, evenly spaced; the interface takes the list and the bin length from here and assumes neither
  readonly results: Readonly<Record<Zone, Readonly<Record<string, ZoneResult>>>>;      // keyed by Zone then String(Bin)
  readonly hindsight: Readonly<Record<Zone, Readonly<Record<string, ZoneResult>>>>;    // same keying; hindsight true throughout
  readonly series: Readonly<Record<Zone, readonly WitnessSeries[]>>;
  readonly beaconCells: Readonly<Record<string, readonly BeaconCell[]>>;               // keyed by String(Bin)
  readonly familyCounts: Readonly<Record<string, Readonly<Record<FamilyId, FamilyCounterBin>>>>; // keyed by String(Bin), then Family
  readonly creditLines: readonly string[];
  readonly verifiedAccount: VerifiedAccount;
}

export interface CatalogEntry {
  readonly id: string;
  readonly name: string;                 // validator rejects "blackout"/"power outage", same rule as ReplayBundle.name
  readonly kind: BundleKind;
  readonly zones: readonly Zone[];
  readonly zoneTimeZones: Readonly<Record<Zone, string>>;
  readonly bundlePath: string;           // relative to catalog/, e.g. "iberia.json"
  readonly assumedOnsetUtc: string;
  readonly verifiedOnsetUtc: string | null;
  readonly timeZone: string;
  readonly verdict: "match" | "differs" | "no-precise-source";
}

export interface CatalogIndex {
  readonly generatedBy: { readonly script: string; readonly inputs: readonly string[]; readonly generatedAt: string };
  readonly events: readonly CatalogEntry[];
}

export interface ScoreboardHeadline {
  readonly [field: string]: Fact | "not run" | "not defined" | boolean | string | number;
  // read by the Figure_Component field-by-field; see the scoreboard page contract below for the fields this design reads
}
```

`ReplayBundle.results` and `.hindsight` key by `Zone` and then by `String(Bin)` rather than nesting arrays, so that the Theatre can do an O(1) lookup for "the ZoneResult of this Zone at this Bin" without a scan — the Rail re-sorts every Bin change (Requirement 9.11) and the panel re-reads the selected Zone on every scrub tick (Requirement 11), so this lookup is on the hot path of the 200 ms transition budget (Requirement 7.13, 21.2).

`WitnessSeries.points` is always present (the fused/derived figure the engine computed); `rawPoints` is null exactly when the bundle does not carry the underlying raw series for that Family, per Requirement 11.8-11.9 and the `data-truth` steering's rule that IODA/RIPEstat payloads are never committed, cached, or re-served. There is no network fallback: a panel with `rawPoints: null` renders the fixed line "Raw series not stored here" with `creditLine` and `ownerUrl`, nothing more. The `FamilyCounterBin.expected`/`.silent` fields are `Fact | null`, never a defaulted `0`, matching Requirement 8.6 ("leave that part out", never draw zero).

## Components and Interfaces

### Component tree

```
App
├── NavBar                          (links to the 5 pages, keyboard-reachable)
├── Router                           (path -> page, see Data Models: Router)
│   ├── HomePage                     ("/")
│   │   └── Map (mode="bare-land-only")
│   ├── ReplayCataloguePage          ("/replay")
│   │   └── CatalogueRow[]
│   │       └── Figure (onset, local time)
│   ├── TheatrePage                  ("/replay/:event")
│   │   ├── BundleLoader             (fetch + validate, see Data Flow)
│   │   └── BundleProvider (React context)
│   │       ├── SimulationBanner     (shown WHILE bundle.kind === "simulation")
│   │       ├── Map (mode="replay")
│   │       │   ├── CountryLayer
│   │       │   ├── BeaconLayer[]    (one per Family, beacon view)
│   │       │   └── ZoneLabel[]      (HTML, not glyphs)
│   │       ├── Rail
│   │       │   └── RailRow[]
│   │       │       └── MiniTrace
│   │       ├── RightPanel           (hidden when cinema class is set)
│   │       │   ├── Headline
│   │       │   ├── FusedTraceChart
│   │       │   ├── WitnessChart[]
│   │       │   ├── WitnessStatusList
│   │       │   ├── AttributionSection
│   │       │   ├── VerifiedAccountSection
│   │       │   └── CreditLines
│   │       ├── FamilyCounterBar     (beacon view)
│   │       └── TimeBar
│   ├── ScoreboardPage                ("/scoreboard")
│   │   ├── HeadlineFigures
│   │   │   └── Figure[]
│   │   └── ScoreboardTable
│   ├── SourcesPage                   ("/sources")
│   │   └── WitnessRow[]
│   └── NotFoundPage / NoReplayPage
└── (every Figure anywhere above renders through) Figure
```

Two components named in the previous revision of this design no longer exist: **AssemblyControl** and the Owner-API reader. Assemble mode (`?assemble=1`) is removed — it is not a requirement in this spec, and `?cinema=1` is the only query parameter the Observatory_App recognises (Requirement 17.5). The home page no longer shows a replay-count Figure (Requirement 4.7 forbids a replay count on any page, including `/`); the home page's only content is the Bare_Land map, the fixed text and the link to `/replay`.

`Map`, `BeaconLayer` and the MapLibre runtime are one lazy chunk (`React.lazy`), loaded only once a page that needs the map mounts; `Rail`, `NavBar` and text content never import `maplibre-gl` directly (Requirement 6.9).

### Screens, ASCII

Each screen is drawn once at 1440 px wide (desktop) and once at 390 px wide (phone), per Requirement 20.1-20.2.

#### `/` — Home, 1440 wide

```
+--------------------------------------------------------------------------------+
| Flatline   Home  Replay  Scoreboard  Sources                                   |
+--------------------------------------------------------------------------------+
|                                                                                |
|                          [ map: every zone is Bare_Land ]                      |
|                                                                                |
|                                                                                |
|   Live feed not connected in this build.                                      |
|   No zone is drawn because this build reads no live source.                   |
|   -> Replay a recorded event.                                                 |
|                                                                                |
+--------------------------------------------------------------------------------+
| Made with Natural Earth                                                        |
+--------------------------------------------------------------------------------+
```

#### `/` — Home, 390 wide

```
+----------------------------+
| Flatline            [=]    |
+----------------------------+
|                            |
|   [ map, all zones bare ]  |
|                            |
+----------------------------+
| Live feed not connected    |
| in this build.             |
| No zone is drawn because   |
| this build reads no live   |
| source.                    |
|                            |
| -> Replay a recorded event.|
+----------------------------+
| Made with Natural Earth    |
+----------------------------+
```

Neither width shows a count of replays anywhere on this page (Requirement 4.7); the link text is exactly "Replay a recorded event" (Requirement 3.2), which contains neither "blackout" nor "power outage".

#### `/replay` — catalogue, 1440 wide

```
+--------------------------------------------------------------------------------+
| Flatline   Home  Replay  Scoreboard  Sources                                   |
+--------------------------------------------------------------------------------+
| Replays                                                                        |
|                                                                                |
|  Iberian event           ES, PT    2025-04-28 10:33 UTC (12:33 Europe/Madrid)  |
|                           Verified onset - match - reference                   |
|  ------------------------------------------------------------------------      |
|  Chile event              CL        2025-02-25 18:16 UTC (15:16 America/Sant.)  |
|                           Verified onset - match - reference                   |
|  ------------------------------------------------------------------------      |
|  Iberia drill [Simulation. Not a real event.]   ES, PT    2025-04-28 ...       |
|  ------------------------------------------------------------------------      |
+--------------------------------------------------------------------------------+
```

Event names here are illustrative placeholders for this design document only; the word rule (Requirement 14.10) applies to the Replay_Bundle's and Catalog_Index's actual `name` field, enforced by the Bundle_Validator (Requirement 5.8) rejecting any `name` containing "blackout" or "power outage" in any case.

#### `/replay` — catalogue, 390 wide

```
+----------------------------+
| Flatline            [=]    |
+----------------------------+
| Replays                    |
|                            |
| Iberian event               |
| ES, PT                     |
| 2025-04-28 10:33 UTC       |
| (12:33 Europe/Madrid)      |
| Verified onset - match     |
| ---------------------------|
| Chile event                 |
| CL                         |
| 2025-02-25 18:16 UTC       |
| ---------------------------|
+----------------------------+
```

#### `/replay/<event>` — Theatre, 1440 wide

```
+--------------------------------------------------------------------------------+
| Flatline   Home  Replay  Scoreboard  Sources                                   |
+------------+---------------------------------------------------+---------------+
| RAIL 320px |                    MAP                             | PANEL 420px  |
|            |                                                     |              |
| ES Confirmed 0.93 ~~~~trace~~~~                                   | Spain        |
| PT Confirmed 0.91 ~~~~trace~~~~                                   | Confirmed    |
| FR Quiet    0.02  ~~~~trace~~~~                                   | 0.93         |
| ...                                                                | [fused trace]|
|            |                                                     | [chart]      |
|            |                                                     | [chart]      |
|            |                                                     | Attribution: |
|            |                                                     |  electrical  |
|            |                                                     | Verified:    |
|            |                                                     |  match, ref. |
+------------+---------------------------------------------------+---------------+
| 10:33 UTC (12:33 Europe/Madrid)   [<] [Play] [>]  o--------|---------o          |
|                              Verified onset marked at |                         |
+--------------------------------------------------------------------------------+
```

The Rail probability column shows a bare number with no interval, per Requirement 9.3 and 14.6; the panel headline probability (32 px) is likewise a bare number (Requirement 11.2, 14.6) — only the fused dark share shown below the headline carries an interval (Requirement 11.3, 14.7).

#### `/replay/<event>` — Theatre, 390 wide (bottom sheet)

```
+----------------------------+
| Flatline            [=]    |
+----------------------------+
|                            |
|          MAP               |
|                            |
+----------------------------+
| == bottom sheet ==         |
| ES Confirmed 0.93          |
| PT Confirmed 0.91          |
| FR Quiet    0.02           |
| --- (scroll for panel) --- |
| Spain / Confirmed          |
| [fused trace]              |
| [chart] [chart]            |
| Attribution: electrical    |
| Verified: match, reference |
+----------------------------+
| 10:33 UTC (12:33 Madrid)   |
| [<] [Play] [>]  o----|----o |
+----------------------------+
```

#### `/scoreboard` — 1440 wide

```
+--------------------------------------------------------------------------------+
| Flatline   Home  Replay  Scoreboard  Sources                                   |
+--------------------------------------------------------------------------------+
| Scoreboard                                        gate: pass  hash: 7f3a1c9e   |
|                                                                                |
| Events detected at watch     13 of 13   [measured]                             |
| Events detected at confirmed 12 of 13   [measured]                             |
| False alarms (watch)         0.4 per 1,000 zone-hours  95% upper bound          |
| False alarms (confirmed)     0.1 per 1,000 zone-hours  bounded but not verified |
| Median delay to confirmed    1,320 s    [inferred]                             |
|                                                                                |
| [ Detection table ]   [ Ablation table ]   [ Control accounting ]              |
|                                                                                |
| Method: two paragraphs from docs/METHOD.md (generated) -> full method          |
| Credit lines: ...                                                              |
+--------------------------------------------------------------------------------+
```

#### `/scoreboard` — 390 wide

```
+----------------------------+
| Flatline            [=]    |
+----------------------------+
| Scoreboard                 |
| gate: pass  hash: 7f3a1c9e |
|                            |
| Events at watch   13 of 13 |
| Events at confirmed 12/13  |
| False alarms (watch) 0.4   |
|  per 1,000 zone-hours      |
|  95% upper bound           |
| ...                        |
| [tables, stacked]          |
| Method -> full method      |
+----------------------------+
```

#### `/sources` — 1440 wide

```
+--------------------------------------------------------------------------------+
| Flatline   Home  Replay  Scoreboard  Sources                                   |
+--------------------------------------------------------------------------------+
| Sources                                                                        |
|                                                                                |
| RIPE Atlas probes       Data: RIPE Atlas (RIPE NCC)       Recorded here        |
|   Service Terms and Conditions v3.5 -> link                                    |
| ------------------------------------------------------------------------       |
| IODA                    Data: IODA, Georgia Institute of Technology  Read live |
|   No redistribution licence published -> link                                  |
| ------------------------------------------------------------------------       |
| ...                                                                            |
| Made with Natural Earth. ISC licence for world-atlas.                          |
+--------------------------------------------------------------------------------+
```

The "Read live" / "Recorded here" distinction on this page describes the Witness_Registry's own `storable` flag and is independent of this spec's owner-API removal: this spec never performs that live read itself, it only states, in words taken from the registry, whether a source's payload is ever stored in a bundle.

#### `/sources` — 390 wide

```
+----------------------------+
| Flatline            [=]    |
+----------------------------+
| Sources                    |
|                            |
| RIPE Atlas probes          |
| Data: RIPE Atlas (RIPE NCC)|
| Recorded here              |
| Service Terms... -> link   |
| ---------------------------|
| IODA                       |
| Read live                  |
| ---------------------------|
| Made with Natural Earth.   |
+----------------------------+
```

#### Cinema mode (`?cinema=1`), 1440 wide — Rail, panel and nav hidden

```
+--------------------------------------------------------------------------------+
|                                   MAP                                          |
|                                                                                |
|                                                                                |
|                                                                                |
| 10:33 UTC (12:33 Europe/Madrid)              Spain: Confirmed                  |
| Made with Natural Earth. Data: RIPE Atlas (RIPE NCC). Data: IODA...             |
+--------------------------------------------------------------------------------+
```

Cinema mode at 390 wide is the same layout scaled to the viewport: full-bleed map, one line of clock and Level_Word, one line of credits. The Simulation_Label appears above the clock line whenever the loaded bundle's `kind` is `"simulation"` (Requirement 16.2), in both widths. The Cinema_Class is a CSS class only — `apps/web/src/theatre/cinema.css` hides `.rail`, `.right-panel` and `.nav-bar` with `display: none` when the class is present on the page root; no React state, no mode object and no "cinema mode" branch exists anywhere in the component tree. The `Time_Bar` keyboard controls keep working because they are not among the hidden elements (Requirement 17.4).

## Data Flow: from a bundle to the map, the rail and the panel

```mermaid
sequenceDiagram
    participant U as User
    participant R as Router
    participant L as BundleLoader
    participant V as catalog-types validateReplayBundle
    participant C as BundleContext
    participant M as Map
    participant RL as Rail
    participant P as Right panel

    U->>R: open /replay/iberia
    R->>L: fetch catalog/iberia.json
    L->>V: validateReplayBundle(json)
    alt invalid
        V-->>L: { ok: false, path }
        L-->>C: set loadError("This replay file is not valid", path)
        C-->>R: render error page, no map drawn
    else valid
        V-->>L: { ok: true, value: bundle }
        L-->>C: set bundle, selectedBin = bins[0], selectedZone = null
        C-->>M: zones, results[zone][bin] for each zone at selectedBin
        C-->>RL: results[*][selectedBin], ordered by level then probability
        Note over RL: order computed once per Bin change, pure function of the snapshot
        U->>RL: select zone (or select on Map)
        RL-->>C: setSelectedZone(zone)
        C-->>M: highlight same zone
        C-->>P: bundle.results[zone][selectedBin], series[zone], verifiedAccount
        P->>P: render Headline, FusedTraceChart, WitnessChart[] from the one ZoneResult + series
        U->>TimeBar: scrub to new Bin
        TimeBar-->>C: setSelectedBin(bin)
        C-->>M: re-read results[*][bin], transition fill/outline/hatch once, <= 200ms
        C-->>RL: re-sort rows for bin, no animation
        C-->>P: re-read results[zone][bin], update charts' current-bin marker
    end
```

One `BundleContext` (React context) is the single source of truth once a bundle is loaded: `{ bundle, selectedBin, selectedZone, beaconLayersOn, hindsightOn }`. The Map, the Rail and the panel are three independent readers of the same context; none of the three derives a value another does not already have from the bundle, so the Map's fill, the Rail's order and the panel's headline are provably the same read of the same `ZoneResult` object for a given `(zone, bin)` pair — there is no second, parallel computation of level or probability inside a component.

Beacon cells and family counts follow the same read path but key by `String(bin)` only (not by zone first), since a Beacon_Cell may span a cell that does not resolve to one Zone (`BeaconCell.zone` nullable); the Map groups cells into per-Family GL layers at render time, it does not pre-group them at load time, so switching a Family's visibility toggle is a style-layer visibility flip, not a data reload. There is no `assemblyState` in `BundleContext`: assemble mode is removed from this spec (see Components and Interfaces, and Decision 6 below).

Series data — fused `points` and, where present, `rawPoints` — arrives inside the bundle exactly like every other field; there is no second fetch, no owner-API client, and no state machine for an in-flight read anywhere in this flow. A chart that lacks `rawPoints` renders its fixed fallback line synchronously from the bundle it already has.

## Data Models

### Router

A hand-written router (Requirement 2.7 forbids a routing library beyond what ships with React): a `<Router>` component holds `window.location.pathname` and `window.location.search` in state, listens to `popstate`, and exposes `navigate(path)` that calls `history.pushState` then updates state. Five static routes plus the two fallbacks:

```ts
type Route =
  | { page: "home" }
  | { page: "replay-list" }
  | { page: "theatre"; eventId: string }
  | { page: "scoreboard" }
  | { page: "sources" }
  | { page: "not-found" }
  | { page: "no-such-replay"; eventId: string };

function matchRoute(pathname: string, catalogIndex: CatalogIndex | null): Route;
```

`matchRoute` is a pure function: given the `pathname` and (for `/replay/<event>`) the already-loaded `CatalogIndex`, it returns one `Route`. `/replay/<event>` only resolves to `"no-such-replay"` once the Catalog_Index has loaded and been checked (Requirement 2.5); before that it optimistically returns `"theatre"` and the Theatre page itself shows the "No replay with this id" text if the id turns out absent, so routing never blocks on a network read.

### State and context

- `BundleContext` — one bundle's live view state (above). No `assemblyState` field.
- `CatalogContext` — the `CatalogIndex` (or its load error), read by `/replay`, by the Router's not-found check, and by `/` only to render navigation (never a replay count, Requirement 4.7). Loaded once per app session, not per page.
- `ScoreboardContext` — the `Scoreboard_File` (or its load error), read only by `/scoreboard`.
- `CinemaFlag` — derived from `URLSearchParams` on every render of the Theatre: a single boolean, read directly from the current `search` string held by the Router, since it is a pure function of the URL and must stay in sync with back/forward navigation (Requirement 2.3). No page links to the cinema view (Requirement 17.6). A `keydown` handler for Escape, active only while the flag is set, removes `?cinema=1` from the URL through the Router and so leaves cinema mode (Requirement 17.7). `?assemble=1` and every other query parameter are not recognised; Requirement 17.5 requires the Observatory_App to support no other query parameter that changes the view, so an unrecognised parameter has no effect.
- No Redux, Zustand, MobX or other state library (Requirement 2.7); no CSS framework.

### Settings module

`apps/web/src/settings.ts` is the one place for the fixed numbers of the app, each named once and imported where used: `PLAY_RATE_MS` (time between two playback steps), `MAX_BUNDLE_KB_COMPRESSED` (600, gated by the build, Requirement 5.13) and `MIN_VISIBLE_WIDTH_KM` (3,000 at the equator on a 1440 px window, from which the Map derives its maximum zoom, Requirement 6.7). No other file holds these numbers. The interface assumes no number of Bins and no Bin length: both come from `bundle.bins` (Requirement 5.14). The Test_Bundle alone is built with at most 100 Bins of 5 minutes.

### Scrubber conversion

`binToPosition(i, bins, width)` returns the unrounded pixel position of Bin `i`, proportional to its time between the first and the last Bin, so uneven Bin widths are handled. `positionToBin(x, bins, width)` returns the index of the Bin whose time is nearest the time at `x`. On unrounded positions `positionToBin(binToPosition(i)) === i` for any width and number of Bins. On whole-pixel positions only two weaker facts hold: `positionToBin` never decreases as `x` grows, and it returns every Bin when the track has at least as many pixels as there are Bins. The arrow keys do not use these functions: they change the index by exactly one, whatever the width.

### CSS tokens

Every token of the `design` steering is declared once as a CSS custom property on `:root` and used nowhere as a literal hex value in component code:

```css
:root {
  --night: #0B0E14;
  --panel: #121722;
  --hairline: #222A38;
  --ink: #E8EAF0;
  --ink-soft: #8D96A8;
  --light: #F2B84B;
  --watch: #F2B84B;
  --confirmed: #FF4D6D;
  --stale: #5B6475;
}
```

A lint rule (`stylelint` or an ESLint plugin restricting raw hex literals under `apps/web/src`) is listed in the Testing Strategy to keep this true as the app grows.

### `@fontsource` and chunking

- `@fontsource/ibm-plex-sans` and `@fontsource/ibm-plex-mono` are regular dependencies of `apps/web`, imported once in the app entry point (`import "@fontsource/ibm-plex-sans/400.css"`, `/600.css` for headings, `/ibm-plex-mono/400.css` for Figures), self-hosted and bundled by Vite — no `<link>` to a font CDN (Requirement 22.1).
- Vite code-splitting: the `Map` component (and everything that imports `maplibre-gl`) is loaded with `React.lazy(() => import("./map/Map"))` behind a `<Suspense>` whose fallback is the Rail's own loading state, not a spinner that exceeds 1 second (Requirement 21.4). The country-shapes GeoJSON file and the hatch pattern image are fetched by the Map chunk itself, not bundled into the JS.
- Vite `build.rollupOptions.output.manualChunks` separates: `vendor-react` (react, react-dom), `vendor-maplibre` (maplibre-gl, loaded lazily as above), and the app code. Fonts are emitted as static assets referenced by `@font-face`, not inlined as base64, so they do not inflate the JS chunks.

### The two size budgets, defined

Requirement 22.5-22.6 sets two separate budgets and requires the build to print both.

**First-load budget (450 KB compressed, before the Map chunk).** The first load is: the HTML document, `vendor-react` chunk, the app shell chunk (Router, NavBar, Rail, Figure, CSS), the two font files actually used above the fold (Plex Sans 400, Plex Mono 400 — the weight-600 and any chart-only font subsets are not part of first load), and the CSS custom properties sheet. It excludes: `vendor-maplibre`, the country-shapes GeoJSON, the hatch pattern image, any witness chart code that only runs inside a selected Zone's panel, and any bundle or catalog JSON (those are data, fetched after first paint, not JS/CSS/font weight).

**Total page weight (with the Map chunk).** The sum of every asset above plus `vendor-maplibre`, the country-shapes GeoJSON, and the hatch pattern image generated at runtime (which has no file weight, but the canvas/image-data code that generates it does, and counts).

Both figures are computed as the sum of gzip-compressed sizes of exactly the files above, by a build-time script (see Testing Strategy) that runs as part of `npm run build`, prints both numbers with their file lists, and fails the build when the first-load figure exceeds 450 KB. The total page weight is printed for visibility and is not itself a hard gate in this spec (Requirement 22.5 only binds the first-load figure); Requirement 22.6 only requires both numbers to be printed.

### Every zone state and its exact words

This table is the single place that lists the words shown for a Zone, a witness or a trace state; no component introduces a synonym.

| State | Exact text shown | Where | Source field |
| --- | --- | --- | --- |
| Level `none`, not hatched | "Quiet" | Rail row, panel headline | `Level_Word`, Requirement 14.4 |
| Level `watch` | "Watch" | Rail row, panel headline, Map outline label | `Level_Word` |
| Level `confirmed` | "Confirmed" | Rail row, panel headline, Map outline label | `Level_Word` |
| Recovering | "Recovering" shown beside the Level_Word | panel headline | `ZoneResult.episode.recovering` |
| Hatched_Zone, note is "No witnesses here" | "No witnesses here" | Rail row | `ZoneResult.note === "No witnesses here"` |
| Hatched_Zone, empty `witnesses.used`, no note (or no ZoneResult for the bin) | "No data" | Rail row | empty `witnesses.used` and `note` null, or no ZoneResult for the bin |
| Bare_Land (zone never appears in `bundle.zones`) | zone is not drawn at all, not even hatched; no Rail row | Map | zone id absent from `bundle.zones` |
| Provisional | word "provisional" appended next to the Certainty_Label of every Figure of that Bin | panel, Rail row, Time_Bar, any Figure | `ZoneResult.provisional === true` |
| Hindsight | word "hindsight" appended next to the Certainty_Label; trace labelled "Hindsight" | panel | `ZoneResult.hindsight === true` |
| Witness status: used | "used" | witness status list | `witnesses.used` |
| Witness status: stale | "stale" | witness status list | `witnesses.stale` |
| Witness status: unreachable | "unreachable" — shown with the sentence "the source could not be reached" | witness status list | `witnesses.unreachable` |
| Witness status: no baseline | "no baseline" | witness status list | `witnesses.noBaseline` |
| Witness status: baseline too short | "baseline too short" | witness status list | `witnesses.baselineTooShort` |
| Witness status: no spread (family disagreement precondition) | "no spread" | witness status list | `witnesses.noSpread` |
| Family disagreement | notice naming both Families, each figure shown through the Figure component, no average shown | panel, below witness list | `ZoneResult.disagreements[]` |
| Routes status | "intact" / "not intact" / "no data" | attribution section | `witnesses.routesStatus` |
| Kind wording, electrical | the literal `ZoneResult.kindLabel` string, rendered verbatim with the Verbatim_Marker `kind-label` (contains "power outage" or "blackout" only for this kind) | panel headline, Engine_Reading section | `kindLabel`, gated by `kind === "electrical"` |
| Kind wording, internet_disruption | the literal `kindLabel`, rendered verbatim with the same Verbatim_Marker (worded "disruption ... internet" by the engine, never "power outage"/"blackout") | same | `kindLabel`, `kind === "internet_disruption"` |
| Kind wording, undetermined | "Cause undetermined" | Engine_Reading section | `kind === "undetermined"` (Requirement 13.6) overrides display even if `kindLabel` is non-null |
| No attribution | no attribution shown | Engine_Reading section | Level `none` (Requirement 13.5) |
| Attribution not yet decided | "Not decided yet" in place of the decision Bin | Engine_Reading section | `decidedAt` null (Requirement 13.6) |
| Verified account vs engine reading | two sections, two headings: "Engine reading" and "Verified account" | Theatre | Requirement 13.1 |
| Verified onset known | "Verified onset" | Time_Bar mark, catalogue row | `verifiedOnsetUtc` not null |
| Verified onset unknown (`no-precise-source`) | "Assumed onset" | Time_Bar mark | `verifiedOnsetUtc` null |
| Verdict `differs` | both "Verified onset" and "Assumed onset" marks shown together | Time_Bar | `verdict === "differs"` |
| Simulation | "Simulation. Not a real event." (the fixed Simulation_Label) | every Theatre screen, catalogue row, cinema mode | `bundle.kind === "simulation"` |
| Map chunk / WebGL unavailable | "Map unavailable in this browser" | in place of the Map | lazy import rejected, or no WebGL context |
| Live feed (always, this spec) | "Live feed not connected in this build" | Home page, Time_Bar on `/` | fixed copy, Requirement 3.1, 10.17 |
| Catalog unreadable | "Replay catalogue unavailable" + failure reason | `/replay` | `CatalogContext` load error |
| Catalog empty or absent | "No replay has been built yet" (plain words; not an error style, not the quiet-map look) | `/replay` | `catalog/index.json` absent, or `CatalogIndex.events.length === 0` |
| Bundle invalid | "This replay file is not valid" + path of first failing field | Theatre | validator result |
| Scoreboard absent | "No scoreboard has been built yet" (plain words; not an error style, no figure) | `/scoreboard` | `validation/scoreboard.json` absent |
| Scoreboard invalid | "Scoreboard not built" + failure reason | `/scoreboard` | `ScoreboardContext` type-check error |
| Method text absent | "The method text is not available yet", with the link to `docs/METHOD.md` kept | `/scoreboard` | build recorded the method as not available |
| Registry entry with no credit line/terms | "Terms not on record" | `/sources` row | missing `creditLine` or terms text |
| 404 | "Page not found" | fallback page | unmatched route |
| No such replay | "No replay with this id" | Theatre fallback | event id absent from Catalog_Index |
| Figure withheld (production) | "Figure withheld: source missing" | Figure component | invalid Fact fields, production build |
| No raw series stored | "Raw series not stored here" + credit line + owner link | witness chart | `WitnessSeries.rawPoints === null` |
| Magnitude missing | "Magnitude not available", followed by the engine's `magnitudeMissingReason` exactly as it comes, and no magnitude figure | panel | `magnitude === null` |
| Magnitude shown | Certainty_Label plus "calibrated" or "uncalibrated" | panel | `magnitudeCalibration` |
| No hindsight result for a Bin | "No hindsight result for this bin" | panel, while that Bin is current | hindsight series has a gap at the Bin |
| Dark share wording | always "share of witnesses dark", never a customer count | panel | fixed copy, Requirement 11.21 |
| No shape on the map | "Not drawn on the map: no shape" | Rail row, panel | Zone in `bundle.zones` has no entry in the country shapes file |
| Legend line | "Zones with no outline are not in this replay" | wherever the Map shows a replay | fixed copy, Requirement 7.10 |

All of Requirement 14's open points are resolved: "Quiet" for Level `none` (already fixed by the Glossary and Requirement 14.4, not actually open — see Decision 1 below), and the single probability-of-outage figure never carries an interval anywhere it is shown (Rail, panel headline, correctness properties) — only the fused dark share carries one (Requirement 11.2-11.3, 14.6-14.7).

## The map style

The MapLibre style is one literal JS object built in code (`apps/web/src/map/style.ts`), not a fetched `style.json`, so it never needs a request to a style server:

```ts
export function buildMapStyle(countrySource: GeoJSON.FeatureCollection, hatchImageDataUrl: string): maplibregl.StyleSpecification;
```

- **Background:** one `background` layer, `background-color: var(--night)` resolved to its literal hex at build time (MapLibre style JSON cannot read CSS variables, so `style.ts` imports the same token constants used for the CSS file, keeping one source of truth for the colour values).
- **One GeoJSON source:** `countries`, `type: "geojson"`, `data` set to the parsed `countries.geo.json` (see world-atlas conversion below), with `promoteId: "iso2"` so each feature's id is its ISO 3166-1 alpha-2 code and MapLibre's feature-state API can be used for per-zone fill/outline updates without rebuilding the source on every Bin change.
- **Fill layer** `countries-fill`: `fill-color: var(--light)` (resolved hex), `fill-opacity` driven by a feature-state expression `["feature-state", "litOpacity"]`, set per zone per Bin by `map.setFeatureState({ source: "countries", id }, { litOpacity })`. `litOpacity` is `0.15 + 0.85 * litShare` at Level `none`/`watch` (Requirement 7.3) and is not set (the fill layer's filter excludes the zone) at Level `confirmed`, which draws with no fill at all (Requirement 7.4) — not merely opacity 0, since criterion 7.4 says "no fill", and a Hatched_Zone (Requirement 7.8) is excluded from this layer the same way, drawing through the hatch layer instead.
- **Hatch pattern layer** `countries-stale`: `fill-pattern: "stale-hatch"`, visibility toggled per zone via feature-state (`["case", ["feature-state", "hatched"], 1, 0]` driving opacity, since `fill-pattern` layers do not support per-feature visibility directly — the layer is always present and its opacity expression hides it for zones that are not a Hatched_Zone). The `hatched` feature-state flag is set true exactly when a Covered_Zone's current ZoneResult has an empty `witnesses.used` or a non-null `note`, or has no ZoneResult for the current Bin — the definition of Hatched_Zone, matching the Glossary exactly, independent of Level. The pattern image `"stale-hatch"` is generated in code at startup with an off-screen `<canvas>` (diagonal lines in `--stale` at 45°, tile size 8×8 px) and registered with `map.addImage("stale-hatch", imageData)` — no PNG asset is shipped. The Hatch is used for no other state (Requirement 7.9): it never marks Bare_Land, which gets no layer treatment at all.
- **Outline layers:** `countries-outline-confirmed` (`line-color: var(--confirmed)`, solid, filtered to `["==", ["feature-state", "level"], "confirmed"]`) and `countries-outline-watch` (`line-color: var(--watch)`, `line-dasharray: [2, 2]`, filtered to `"watch"`). Two layers rather than one data-driven line, because dash pattern cannot be data-driven in the MapLibre style spec — it must be a literal per layer. Every Covered_Zone, hatched or not, also gets the plain `--hairline` outline of `countries-outline` (Requirement 7.1).
- **Beacon layers:** one `circle` layer per Family (`beacon-<familyId>`), source `beacon-cells` (GeoJSON of `BeaconCell`s for the current Bin), `circle-radius` scaled by `cellSizeKm` (never below the 100 km floor the Bundle_Validator already enforces), visibility toggled by the per-Family switch.
- **HTML labels, not glyphs:** no `symbol` layer and no font/glyph source is declared in the style. Zone names are separate `<div>` elements absolutely positioned by `map.project([lon, lat])` on every `move`/`render` event, styled with the CSS tokens (IBM Plex Sans, `--ink`), so no glyph PBF or font stack is ever requested from a tile server (Requirement 6.2, 6.8).
- **No external request:** the style's `sources` holds only the one local GeoJSON (served from the app's own origin) and the beacon GeoJSON computed in memory; there is no `sprite` key and no `glyphs` key in the style object at all, which is what keeps criterion 6.2 true by construction rather than by configuration.

### Globe vs. flat projection, and map creation failure

Requirement 6.5-6.6 sets the projection by viewport width alone, with no capability probe: **900 px or wider uses the map library's own globe projection; narrower than 900 px uses the flat (Mercator) projection.** `buildMapStyle` does not set `projection` itself; the `Map` component calls `map.setProjection({ type: window.innerWidth >= 900 ? "globe" : "mercator" })` once on mount and again on every `resize` past the 900 px boundary. There is no feature-detection branch, no `maplibregl.supportsGlobe()`-style check, and no fallback path for "globe unsupported" — the map library used is pinned to a version that ships globe support, and the one input to the projection choice is `window.innerWidth`.

If `Map` cannot be created at all — the lazy chunk's dynamic `import()` rejects, or `new maplibregl.Map(...)` throws, or the browser has no WebGL context — the Map's own error boundary catches this independently of the projection logic and renders "Map unavailable in this browser" in the Map's slot (Requirement 6.10). Because `Map` is a leaf under its own `<Suspense>`/error boundary and every other component (`Rail`, `RightPanel`, `TimeBar`, `NavBar`) reads `BundleContext` directly rather than through the `Map` component, none of them re-renders, unmounts, or loses state when this boundary trips: the Rail keeps its selection and order, the Time_Bar keeps scrubbing, and the panel keeps showing the selected Zone's data — only the Map's own rectangle on screen changes. This is the same "one broken input cannot blank the whole app" principle applied in Error Handling below to every other loader.

### `world-atlas` build-time conversion, under 400 KB

A build script owned by `apps/web`'s own `build` script (never `scripts/`, which `structure.md` reserves for the engine-side scripts) reads `world-atlas`'s `countries-110m.json` (or `50m` if the 110m resolution does not carry every needed code), converts TopoJSON to GeoJSON with `topojson-client`, and simplifies with `topojson-client`'s own simplification helpers (tuned until the output is under 400 KB uncompressed). Each feature is re-keyed by its ISO 3166-1 alpha-2 code read from `world-atlas`'s `id` (numeric ISO 3166-1 **numeric** code, requiring a lookup table from numeric to alpha-2, committed as a small JSON next to the script since `world-atlas` ships numeric codes, not alpha-2). A `world-atlas` feature whose numeric id has no entry in that lookup table is logged to the build output (`console.log` captured by the build log) and left out of the file (Requirement 6.4). Output: `apps/web/public/countries.geo.json`, with a header comment block (as a sibling `.meta.json`, since GeoJSON has no comment syntax) naming the script and the `world-atlas` version used, per Requirement 22.10.

## Beacon view and reduced motion

- **Beacon view** is a Map mode, not a separate page: a boolean per Family (`beaconLayersOn: Record<FamilyId, boolean>` in `BundleContext`) drives the visibility of each `beacon-<familyId>` layer and the matching `FamilyCounter` Figure. Cells are drawn exactly as stored in `bundle.beaconCells[String(bin)]`; the Map performs no aggregation, invention or re-binning of cells, and draws only cells with `cellSizeKm >= 100` — a cell below that floor cannot exist in a validated bundle, since `validateReplayBundle` rejects it (Requirement 5.7, 8.4).
- **Family counters** read `bundle.familyCounts[String(bin)][familyId]` directly — never a count of currently-rendered cells — so a counter stays correct even while its layer is toggled off (Requirement 8.6-8.8). A counter whose `expected` or `silent` Fact is absent for the Bin omits that part of the "6,294 expected, 812 silent" string rather than showing a zero (Requirement 8.6), and the word "connected" never appears in a Family_Counter (Requirement 8.7).
- **No assemble mode.** The earlier revision of this design had an `?assemble=1` mode that started every counter at zero and animated a "lighting up" sequence. It is removed: no current requirement describes it, Requirement 17.5 explicitly limits the Observatory_App to the `cinema` query parameter and no other, and the Test_Bundle's home-page text "Replay a recorded event" and the word rule (Requirement 14.10) leave no room for a feature that is not named anywhere in requirements.md. `BundleContext` carries no `assemblyState`.
- **Reduced motion:** `window.matchMedia("(prefers-reduced-motion: reduce)")` is read once at mount and stored in context. When true: the 200 ms Map/Rail/panel transitions (Requirement 7.13, 21.2) are replaced with an immediate state change (`transition: none` via a `[data-reduced-motion="true"]` attribute on `<html>`, matching the CSS rule in the `design` steering); the beacon fade-to-new-count (Requirement 8.9) likewise becomes an immediate swap.
- No component anywhere uses a CSS `animation` with `infinite`, a spinner mounted for more than 1 second, or a `setInterval`-driven loop; the only timer-driven motion is Play on the Time_Bar, which advances exactly one Bin per tick and stops at the last Bin (Requirement 10.7-10.9, 10.12, 21.1, 21.5-21.6).

## The Figure component contract

```ts
export interface FigureProps {
  readonly value: number;
  readonly unit: Unit;
  readonly sourceId: readonly string[];
  readonly observedAt: Bin | string;   // epoch seconds or ISO 8601; both render the same instant (Requirement 1.8)
  readonly retrievedAt: Bin | string;
  readonly certainty: Certainty | string;  // string so an invalid value is representable and checkable
  readonly provisional?: boolean;
  readonly hindsight?: boolean;
  readonly mode: "development" | "production";  // injected, not read from import.meta.env inside the component
}

export function Figure(props: FigureProps): JSX.Element;
```

`Figure` is the only component in `apps/web` allowed to render a bare value with a unit; every other component passes its numbers through `Figure` (Requirement 1.2). `mode` is an explicit prop rather than an internal `import.meta.env.DEV` read, precisely so that one test file can render both the development branch and the production branch in the same run without a build-mode switch (Requirement 1.7); the app's top-level entry point is the only caller that passes `mode: import.meta.env.DEV ? "development" : "production"` — every other call site, including every test, passes `mode` explicitly. Its validation step runs before any rendering branch:

```ts
function findMissingField(props: FigureProps): string | null {
  if (props.sourceId.length === 0) return "sourceId";
  const validCertainties: readonly Certainty[] = ["official", "measured", "inferred", "reference"];
  if (!validCertainties.includes(props.certainty as Certainty)) return "certainty";
  return null;
}
```

- **`mode: "development"`:** if `findMissingField` returns non-null, `Figure` throws `new Error(\`Figure is missing required field: ${field}\`)` during render (Requirement 1.5). This surfaces at the call site in development and in component tests, so a component that forgets a `sourceId` fails its test immediately.
- **`mode: "production"`:** the same check runs, but instead of throwing, `Figure` renders the text "Figure withheld: source missing" in place of the value (keeping the unit, source-chip area empty, and the certainty label area empty) and calls `console.error` with the same message the development mode would have thrown, so the failure is still visible in a browser console or an error-tracking integration without crashing the page (Requirement 1.6).
- The source chip is built from `sourceId` (an array, since a fused Figure may cite more than one witness) joined against the Witness_Registry's `creditLine` for each id — never a logo, never a raw id string shown to the user.
- `observedAt`/`retrievedAt` accept either an epoch-seconds `Bin` or an ISO 8601 string; a shared `toInstant(value: Bin | string): Date` normalises both before formatting (Requirement 1.8), covered by a unit test since it is a two-branch conversion, not a space worth 100 random cases.
- Tabular figures: `Figure`'s root element carries `font-family: var(--font-mono)` and `font-variant-numeric: tabular-nums` (Requirement 1.4).
- `provisional`/`hindsight` append the words "provisional"/"hindsight" next to the Certainty_Label (Requirement 1.9-1.10); both may be true at once (a provisional hindsight figure), in which case both words are appended, in that order.

## Dark share per family and raw series — no third-party request

Requirement 11.6-11.9 and the `data-truth` steering's rule that IODA/RIPEstat payloads are never committed, cached, or re-served, together remove any live read from this spec. Every `WitnessChart` plots `WitnessSeries.points` — the dark share per Family, already computed by the engine and written into the bundle by `replay-catalog` — and nothing else is fetched:

```ts
function renderWitnessChart(series: WitnessSeries, currentBin: Bin, onsetMark: Bin): JSX.Element;
```

- The chart always plots `series.points` (Requirement 11.6), labelled with `series.unit`, `series.certainty` (always `"inferred"` for a dark-share series), and the credit line.
- WHERE `series.rawPoints` is not null, the chart draws it as a second line in the same chart with its own credit line (Requirement 11.8).
- WHERE `series.rawPoints` is null, the chart shows one fixed line, "Raw series not stored here", with `series.creditLine` and a link to `series.ownerUrl` (Requirement 11.9) — this is static text read from the bundle, not a loading state, since no request is ever made to find out whether the raw series exists; the bundle already states it via `rawPoints === null`.
- A null point in either line draws a gap, never a zero, a repeated previous value, or an interpolated value (Requirement 15.2); this is the one Series rule and it is applied identically to `points` and `rawPoints`, and to every other Series in the bundle (the fused trace, the Rail's mini-trace), stated once here rather than once per chart.
- The app's only outbound request, for every page this spec covers, is to its own origin (Requirement 22.2). There is no `fetch` call anywhere in `apps/web`'s runtime code outside the bundle/catalog/scoreboard JSON loads and the country-shapes GeoJSON load, all of which are same-origin. The link in `series.ownerUrl` is an `<a>` tag the user may click, not a request the app makes.

The previous revision of this design described an "Owner-API trace reads" state machine (`idle`/`loading`/`ready`/`failed`) that fetched IODA/RIPEstat directly from the browser. It is removed in full: there is no `readOwnerApi` function, no `OwnerApiReadState` type, and no per-chart fetch lifecycle anywhere in this design. The `/sources` page's "Read live" wording (see Screens, ASCII, above) describes how the Witness_Registry classifies a source for `replay-catalog`'s own build-time use, not a capability of the Observatory_App.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Reflection on redundancy before writing properties

The prework above marks eleven criteria as property-testable. Reviewing them for redundancy:

- The Figure component's development-throw and production-withhold branches (1.5, 1.6) share one generator (a `FigureProps` with one broken field) but assert opposite outcomes, gated by the injected `mode` prop rather than two separate build pipelines; they are written as one property with two outcome clauses, not two properties, since Requirement 1.7 itself frames them as the same test run with mode injected.
- The fill-opacity monotonicity property (7.5) and the "selecting a zone syncs Map and Rail" property (7.12) are independent invariants over different state (a pure numeric function vs. shared selection state); no overlap.
- The beacon "no invented cells" property (8.3) and the "counters independent of visible layers" property (8.6-8.8) test opposite directions: one asserts the rendered cell set never exceeds or invents beyond the input, the other asserts the counter is independent of which cells are toggled visible. Both are kept.
- The Rail ordering property (9.1-9.2) and the "hatched zone shows no level/probability/trace" property (9.5) are about the same component but disjoint invariants (sort stability vs. a rendering exclusion rule for a different subset of rows); kept separate.
- The word-rule property (14.10) and the Bundle_Validator's rejection of a `name` containing "blackout"/"power outage" (5.8) look related but test different layers: one is a rendering-output invariant over arbitrary pages, the other is a validator-input invariant over arbitrary bundle/catalog JSON. A bundle could in principle be hand-edited to bypass the validator in a test harness, so the rendering property must hold independently of the validator; kept as two properties.
- The scrubber round-trip property (10.6) and the Rail ordering property (9.1-9.2) are unrelated domains (index arithmetic vs. sort stability); no overlap.
- The validator's "never throws on any JSON value" property (5.9) and the series-gap property (15.2) are both about defensive handling of bad or absent data, but at different layers (a type guard over untrusted top-level JSON vs. a rendering rule over a validated series with null points inside it); kept separate.
- The owner-API failure-immutability property from the previous revision no longer applies: there is no network read left in this spec to fail, so no replacement property is written for it.

Nine properties follow.

### Property 1: Fill opacity is bounded and monotonic in lit share, with no fill at confirmed

*For all* pairs of Lit_Share values `a` and `b` with `0 <= a <= b <= 1`, the Map's fill-opacity function returns, at Level `none` or `watch`, a value within `[0.15, 1]` for both, with the value for `a` not greater than the value for `b`; at Level `confirmed`, the function indicates no fill regardless of Lit_Share.

**Validates: Requirements 7.3, 7.4, 7.5**

### Property 2: Figure component enforces its required fields per injected mode

*For all* `FigureProps` values missing a non-empty `sourceId`, missing a `certainty`, or carrying a `certainty` outside `official`/`measured`/`inferred`/`reference`: when `mode` is `"development"`, rendering the Figure throws an error naming the missing field; when `mode` is `"production"`, rendering the Figure shows "Figure withheld: source missing" in place of the value and logs the error, with no throw.

**Validates: Requirements 1.5, 1.6, 1.7**

### Property 3: Selecting a zone on the Map or in the Rail selects the same zone in both

*For all* Replay_Bundle zone lists and any Zone drawn from that list, selecting the Zone through the Map's selection handler or through the Rail's selection handler results in the same `selectedZone` in `BundleContext`, and opens the right panel.

**Validates: Requirements 7.12**

### Property 4: The beacon view draws exactly the cells the bundle provides

*For all* arrays of Beacon_Cell values for a given Bin and Family, the set of points the Map draws for that Bin and Family is exactly the set of cells in the array — no cell, point or count is added, removed or altered.

**Validates: Requirements 8.1, 8.3**

### Property 5: Family counters are independent of which beacon layers are visible

*For all* Family_Counter records for a Bin and any subset of Families toggled visible, the Family_Counter Figure shown for each Family equals the stored Facts for that Family and Bin, regardless of which layers are toggled on or off, and omits a part whose Fact is absent rather than showing zero.

**Validates: Requirements 8.6, 8.7, 8.8**

### Property 6: Rail order is stable under permutation of its input, and a Hatched_Zone shows no level, probability or trace

*For all* permutations of a list of Zone snapshots (each with a Level, a probability, a Zone code, and a Hatched_Zone flag with its `note`), the Rail produces the same ordered output — zones that are not Hatched_Zones sorted by Level (`confirmed`, `watch`, `none`), then by descending probability within a Level, then by Zone code, with every Hatched_Zone placed after them in order of Zone code — and every Hatched_Zone row shows "No witnesses here" or "No data" with no Level_Word, no probability and no trace.

**Validates: Requirements 9.1, 9.2, 9.5**

### Property 7: Scrubber position and Bin index convert back and forth without loss

*For all* Bin counts from 1 to 500 and all track widths, including widths that are not a multiple of the Bin count minus one and Bins of uneven width, converting the position of Bin index `i` to a scrubber position and that position back to a Bin index returns `i`, with positions not rounded to whole pixels. *For all* Bin counts and widths, with positions rounded to whole pixels, the position-to-Bin function never returns an earlier Bin for a greater position, and returns every Bin at least once when the track has at least as many pixels as there are Bins.

**Validates: Requirements 10.6**

### Property 8: "Power outage" and "blackout" never appear outside an electrical Kind_Label or a quoted Verified_Account, anywhere in the app's own copy

*For all* rendered output of any page (`/`, `/replay`, `/replay/<event>`, `/scoreboard`, `/sources`) built from any combination of `ZoneResult`, `CatalogEntry` name, and `VerifiedAccount`, every occurrence of the words "power outage" or "blackout" either falls inside a `kindLabel` string whose `kind` is `"electrical"` and carries the Verbatim_Marker `kind-label`, or falls inside a quoted Verified_Account block carrying the Verbatim_Marker `quote`.

**Validates: Requirements 13.3, 14.10**

### Property 9: The Bundle_Validator never throws, and returns the path of the first failing field

*For all* JSON values, including `null`, a number, a string, an array, and a deeply nested object, `validateReplayBundle` and `validateCatalogIndex` return a result object — `{ ok: true; value }` or `{ ok: false; path }` — and never throw; for any malformed input, the returned `path` names the first field the validator checked that failed.

**Validates: Requirements 5.9**

### Property 10: A null Series point always draws a gap, never a zero, the lowest value, or an interpolation

*For all* `WitnessSeriesPoint` arrays containing at least one null `value`, the rendered line has a gap at every null point, and the value drawn at that point is never `0`, never equal to the minimum of the surrounding non-null values, and never a value interpolated between neighbouring points.

**Validates: Requirements 15.2**

### Property 11: Every registry-like entry produces exactly one row, with a fallback for missing terms

*For all* arrays of Witness_Registry entries, including entries with an empty or missing `creditLine` or terms text, the Sources page renders exactly one row per entry; a row whose entry has no credit line or no terms text shows "Terms not on record" instead of omitting the row.

**Validates: Requirements 19.1, 19.5**

## Error Handling

Every failure mode named in requirements has one fixed text and one fixed scope of effect, listed once here so no component invents a second wording:

| Failure | Detected where | Shown as | Scope |
| --- | --- | --- | --- |
| `catalog/index.json` unreadable or fails `CatalogIndex` type check | `CatalogContext` loader | "Replay catalogue unavailable" + reason | `/replay` page body only; nav stays usable |
| `CatalogIndex.events` is empty, or `catalog/index.json` is absent | `/replay` page | "No replay has been built yet" | `/replay` page body only |
| Route matches no page | Router | "Page not found" + links to `/` and `/replay` | fallback page |
| `/replay/<event>` with no matching Catalog_Index entry | Router / Theatre | "No replay with this id" + link to `/replay` | fallback page |
| Replay_Bundle fails `validateReplayBundle` | `BundleLoader` | "This replay file is not valid" + path of first failing field | Theatre shows no map, no Rail data; nav stays usable |
| `validation/scoreboard.json` absent | `ScoreboardContext` loader | "No scoreboard has been built yet" | `/scoreboard` page body only; no figure |
| `validation/scoreboard.json` fails type check | `ScoreboardContext` loader | "Scoreboard not built" + reason | `/scoreboard` page body only; no figure substituted from elsewhere |
| Map chunk fails to load, or no WebGL context | Map's own error boundary | "Map unavailable in this browser" | Map area only; Rail, panel, Time_Bar keep working (see "Globe vs. flat projection, and map creation failure" above) |
| Witness_Registry entry missing credit line or terms | `/sources` row | "Terms not on record" | that row only; entry id logged to console |
| `catalog/` or `validation/scoreboard.json` absent at build time | `npm run build` | build still completes | pages fall back to "No replay has been built yet" and "No scoreboard has been built yet" at runtime |

Every loader (`CatalogContext`, `ScoreboardContext`, `BundleLoader`) follows the same `EngineResult`-shaped outcome as the engine itself (`{ ok: true; value } | { ok: false; reason }`), so a page's render branch is always a check on one `ok` field, never a try/catch around JSX. A failure in one loader never throws past its own context provider: each provider catches at its own boundary and stores the failure in state, so one broken input (say, a malformed bundle) cannot blank the whole app — the nav, the other pages, and the rest of the current page's chrome stay interactive, matching the Map's own boundary behaviour, applied uniformly to every data source. There is no "Owner-API read failed" row in this table: that failure mode is removed along with the feature that could produce it.

## Testing Strategy

**Dual approach.** Vitest + Testing Library unit/component tests cover concrete examples, accessibility wiring, and the fixed-branch rendering rules identified as `example` or `edge-case` in the prework (routing, panel section wiring per ZoneResult branch, witness status words, cinema-class transitions, scoreboard page branches, keyboard interactions on the Rail and Time_Bar). fast-check property tests cover the eleven universal properties above, each in its own `*.property.test.ts` file next to the code it tests, at a minimum of 100 iterations, tagged with a comment referencing its design property number and text, e.g.:

```ts
// Feature: observatory-map, Property 6: For all permutations of a list of Zone snapshots...,
// the Rail produces the same ordered output.
```

**Why PBT applies here.** The properties above are pure functions (opacity, sorting, the validator, the scrubber round trip, the word-rule scan over rendered text) or small, well-defined state (selection sync, counter independence) with input spaces large enough that random generation finds cases a handful of hand-picked examples would miss — arbitrary floating-point shares near 0 and 1, arbitrary Zone-code tie-breaks, arbitrary malformed `FigureProps` and arbitrary malformed JSON for the validator, arbitrary Bin counts for the scrubber round trip.

**Unit test balance.** Unit tests stay concrete and few per branch: one `ZoneResult` fixture per witness-status value, per kind value, per provisional/hindsight/recovering boolean, per magnitude-missing reason — enough to pin the wiring, not enough to duplicate what the property tests already cover.

**Required component tests:** Rail, Figure, Time_Bar, panel, Simulation_Label — each with Testing Library, asserting the DOM text and roles listed in "Every zone state and its exact words" and the layout/accessibility requirements of Requirement 20.

**Properties, mapped to test files:**
- Rail order stable under permutation, hatched-zone row content → Property 6, in `Rail.property.test.ts`.
- Scrubber position / Bin index round trip, on the real conversion function → Property 7, in `TimeBar.property.test.ts`.
- Fill opacity within bounds, non-decreasing, no fill at confirmed, on the real opacity function → Property 1, in `style.property.test.ts`.
- Figure enforces required fields per injected mode → Property 2, in `Figure.property.test.ts`.
- Selection sync between Map and Rail → Property 3, in `BundleContext.property.test.ts`.
- Beacon cell fidelity → Property 4, in `BeaconLayer.property.test.ts`.
- Family counter independence from layer visibility → Property 5, in `FamilyCounterBar.property.test.ts`.
- Word rule over rendered pages → Property 8, in `word-rule.property.test.ts`, run against every page listed, including the home page's "Replay a recorded event" text and the Test_Bundle's `name`.
- Validator never throws, returns first failing path → Property 9, in `packages/catalog-types/src/validate.property.test.ts`.
- Series null-point gap rule → Property 10, in `WitnessChart.property.test.ts`.
- Sources page row fallback → Property 11, in `SourcesPage.property.test.ts`.

**Validator example tests (Requirement 24.8):** `validate.test.ts` in `packages/catalog-types` asserts `validateReplayBundle` accepts one fully valid fixture bundle; rejects a bundle missing each field the validator reads in turn (one test per field: missing `zoneTimeZones` entry, a `zoneTimeZones` entry that is not an IANA name, a `BeaconCell` with no `family`, a `BeaconCell` with `cellSizeKm` below 100, a `name` containing "blackout" in any case, a `name` containing "power outage" in any case, a `kind` that is neither `"recorded"` nor `"simulation"`, a `Series` missing its source/retrieval-time/certainty); and does not throw when run against a fixed list of non-object JSON values (`null`, `42`, `"a string"`, `[]`, `[[[]]]`, `{}`) in addition to the generated property above.

**Static checks (not PBT, run as part of `npm test` or `npm run build`):**
- Contrast ratio over every text/background CSS custom-property pair declared in the CSS tokens file, failing below 4.5:1 (Requirement 20.6).
- A source scan over `apps/web/src/**` and its built stylesheets failing when it finds the literal text `infinite` or a call to `setInterval` (Requirement 21.6).
- A source and build-output scan failing when it finds a URL to a foreign origin, other than the link targets of the Witness_Registry and the Verified_Account (Requirement 22.3).
- The first-load (450 KB) and total-page-weight budgets, and the per-bundle 600 KB budget, each printed and the first-load and per-bundle figures gated, as a build step (Requirements 5.13, 22.5, 22.6).
- The `countries.geo.json` under-400 KB check (Requirement 6.3).
- A "no file under a test folder appears in `dist/`" check (Requirement 23.5).

**`manual-checklist.md`:** a new file, `.kiro/specs/observatory-map/manual-checklist.md`, lists every check a browser alone can make: no horizontal scroll at 390 px and 1440 px (Requirement 20.3), every interactive element has a 44 px hit target on a touch screen (Requirement 20.8), the home page's map, text and link are visible without scrolling at both widths (Requirement 3.5), and a check of text contrast as actually drawn on screen, each row naming its viewport and its expected result (Requirement 20.13).

**The Figure component's production branch, tested without a production build.** Because `mode` is an injected prop rather than a read of `import.meta.env.DEV`, `Figure.property.test.ts` renders the same component twice per generated `FigureProps` value — once with `mode: "development"` expecting a throw, once with `mode: "production"` expecting the withheld text and a `console.error` call — inside one Vitest run, with no separate production build step and no environment-variable stubbing (Requirement 1.7).

**No end-to-end browser test:** all tests run under Vitest's default environment (`jsdom`) plus `@testing-library/react`; MapLibre's WebGL calls are mocked in component tests that touch the Map (a thin fake implementing the subset of the `maplibregl.Map` API this design calls: `setFeatureState`, `addImage`, `setProjection`, `project`, `on`), so no test downloads a browser or opens a real WebGL context.

**CSS token lint:** an ESLint rule (or a small custom rule) forbidding a literal hex colour string under `apps/web/src/**/*.{ts,tsx}` outside `apps/web/src/map/style.ts` (which must resolve the same token constants, not hand-typed hex) and the one CSS file declaring the tokens, keeping "no component invents a colour" true as the codebase grows.

**Test data (Requirement 23):** the Test_Bundle lives at `apps/web/src/test-support/iberia-test-bundle.ts`, a test-folder path excluded from the production build by Vite's default exclusion of `test-support`/`*.test.*` paths, enforced additionally by the "no file under a test folder in `dist/`" build check above. It is marked `"test data"` in its `name` (e.g. `"Iberian event (test data)"`, never using "blackout" or "power outage"), carries its own `zoneTimeZones`, and is built once, by hand, from `reference/iberia-witnesses.json` and `reference/events.json`. It contains: one Zone at Level `confirmed` (ES), one at `watch`, one at `none`, one Hatched_Zone with the note "No witnesses here", one Hatched_Zone with an empty `witnesses.used` and no note, one Zone with a non-empty `disagreements` entry, one Zone with a provisional Bin, one Zone with no shape in the country file, and one Family with `rawPoints: null`. A second export, `iberia-test-bundle.simulation.ts`, is the same data with `kind: "simulation"` (Requirement 23.4). When `replay-catalog` produces a real bundle for the Iberian event, the test suite replaces the hand-written Test_Bundle with it (Requirement 23.6).

## Dependency plan

The root `package.json` already lists `fast-check`, `vitest`, `typescript`, `eslint`/`prettier`/`typescript-eslint` as devDependencies shared by every workspace, and already declares `apps/web` as a workspace. `apps/web/package.json` currently depends only on `@flatline/engine` and `@flatline/adapters` and has no `devDependencies` or build scripts of its own. Nothing under `apps/web` can run or build yet.

**One `npm install` at the start of implementation**, run from the repository root, adds every package this design needs and no more:

- Runtime, added to `apps/web/package.json` `dependencies`: `react`, `react-dom`, `maplibre-gl`, `world-atlas`, `topojson-client`, `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`.
- `apps/web/package.json` `dependencies` also gains `@flatline/catalog-types` (the new workspace package), alongside the existing `@flatline/engine` and `@flatline/adapters`.
- Build tooling, added to `apps/web/package.json` `devDependencies`: `vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`, `@types/topojson-client`.
- Test tooling, added to `apps/web/package.json` `devDependencies`: `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`. (`vitest` and `fast-check` are already root devDependencies and are inherited by every workspace under npm workspaces; they are not duplicated in `apps/web/package.json`.)
- No new root `package.json` dependency is needed for any of the above — they are all `apps/web`-only concerns. The one root-level addition is the new workspace entry for `packages/catalog-types` in the `workspaces` array, so `npm install` links it: `"packages/catalog-types"`, inserted next to the existing `"packages/engine"` and `"packages/adapters"` lines.
- `packages/catalog-types/package.json` is a new file (created by this spec's implementation, not by editing an existing one) depending only on `@flatline/engine` (type-only) as a workspace dependency; it needs no new third-party package, since its validators are hand-written pure functions with no schema library.

No stylelint, chart library, state-management library, or routing library is added, matching the explicit exclusions in Requirements 2.7 and 11.7. The only root `package.json` line touched is the one `workspaces` array entry adding `packages/catalog-types`; every other dependency line is new content inside `apps/web/package.json` or the new `packages/catalog-types/package.json`.

## Open Decisions

### Decision 1 — where the shared types and the validator live

**Choice:** `packages/catalog-types`, exporting `ReplayBundle`, `CatalogIndex`, the Scoreboard `headline` reader, and the `validateReplayBundle`/`validateCatalogIndex` functions, as laid out in "Why a shared types module, and where it lives" above.

**Reason:** `apps/web` is an app and `replay-catalog` is a generator; neither should depend on the other's build output, and the engine package must stay free of presentation/catalogue shapes (`structure.md`'s separation of `packages/engine` from everything else). `structure.md` already names `packages/catalog-types` with exactly this description ("types of the replay bundle, the catalogue index and the scoreboard headline"); putting the validator in the same package, rather than in `apps/web` as the requirements' Glossary previously implied, follows directly from that line once the validator is understood as part of the shared contract both consumers must agree on — `replay-catalog` needs to run the same validator against its own output before writing a file, which it cannot do if the validator lives inside the UI app. Requirements.md's Glossary entry for Bundle_Validator has been corrected to match. No further steering change is needed.

### Decision 2 — hatch for a Bare_Land zone vs. a Covered_Zone whose witnesses are stale

**Choice:** these are two different states, not one. A Zone absent from `bundle.zones` (Bare_Land) is **not drawn at all** — no fill, no hatch, no outline, nothing on the map or in the Rail. A Covered_Zone that has no `ZoneResult` for the current Bin, or whose current `witnesses.used` is empty, or whose current `note` is not null (a Hatched_Zone, per the Glossary's exact definition), **is drawn with the `--stale` hatch and no fill**, and still gets a Rail row showing "No witnesses here" or "No data".

**Reason:** the Hatch is defined over a Zone the bundle already tracks; hatching every country the bundle never mentions would hatch the entire world map on every replay (a bundle only ever lists the handful of Zones relevant to one event), contradicting the "quiet world is honest, not alarming" intent of the `design` and `product` steering. Drawing nothing for Bare_Land is consistent with Requirement 8.3's "invent no cell" principle, applied to Zones.

### Decision 3 — the word for Level `none`

**Choice:** "Quiet", exactly as the Glossary's `Level_Word` entry and Requirement 14.4 both state directly.

**Reason:** both sources already fix the word; this entry records that "Quiet" is used everywhere `Level_Word` is rendered for `none` (Rail, panel headline, catalogue), with no synonym in a second place, matching "Every zone state and its exact words" above.

### Decision 4 — the per-zone timezone limitation

**Choice:** `ReplayBundle.zoneTimeZones` gives one IANA zone per Zone (Requirement 5.6), and the Time_Bar uses the entry of the selected Zone — or, when no Zone is selected, the entry of the first Zone in Rail order (Requirement 10.3) — for the local time it shows beside UTC. `ReplayBundle.timeZone` (singular) remains as the event-level default. A catalogue row uses the `zoneTimeZones` entry of its first affected Zone (Requirement 4.2).

**Reason:** this corrects the previous revision of this design, which used one event-wide `timeZone` for every local-time display and treated per-Zone zones as a documented limitation. Requirements.md's Glossary now defines `Zone_Time_Zones` explicitly and Requirement 5.6 requires the Bundle_Validator to reject a bundle missing an entry for any Zone, so the per-Zone granularity is a hard requirement, not a future extension — a multi-country event whose Zones span different IANA identifiers (`balcanes`: `Europe/Podgorica`, `Europe/Sarajevo`, `Europe/Tirane`, `Europe/Zagreb`) now renders each Zone's own local time correctly, including at the hand-written Lisbon/Madrid/DST-edge fixture pairs of Requirement 14.9. The round-trip test table for the time-label function (Property candidate retired from the properties list in favour of the fixed-fixture example test, per the prework) must include at least one pair for each of Lisbon and Madrid, and one pair on each side of the daylight-saving change, compared against hand-written expected strings, never against the `Intl` formatter (Requirement 14.9).

### Decision 5 — the source of a Family counter

**Choice:** `ReplayBundle.familyCounts[String(bin)][familyId]`, a value written once by `replay-catalog` directly from the same per-Bin per-Family device counts the engine already computes as `n` for each heartbeat/device Family (piece 3 of the `science` steering). The Observatory_App never derives this number from the Beacon_Cell array.

**Reason:** Beacon_Cell entries are suppressed below 3 devices at 10 km resolution (privacy steering) and may double-count a device whose cell spans a Zone boundary at coarse resolution, so summing visible cells would both undercount and over- or under-count at zone boundaries, and would change with the beacon zoom level and layer toggles — contradicting Property 5 ("independent of which layers are visible"). The engine's own `n` for the Family is already the number the detection model uses as ground truth for that Bin, so reusing it keeps the counter and the detection math pointed at the same number.

### Decision 6 — assemble mode is removed, not redesigned

**Choice:** the `?assemble=1` mode, the `AssemblyControl` component, `assemblyState` in `BundleContext`, and the home page's replay-count Figure are all removed from this design with no replacement. The home page shows only the Bare_Land map, the fixed unavailability text, and the link "Replay a recorded event" (Requirement 3.2); `?cinema=1` is the only recognised query parameter (Requirement 17.5).

**Reason:** requirements.md no longer describes an assemble mode anywhere, and Requirement 4.7 ("no count of replays on any page") and Requirement 17.5 ("no other query parameter that changes the view") together leave no requirement this feature could still satisfy. Carrying it forward in the design would describe behaviour with no acceptance criterion backing it, and no test in the Testing Strategy would be able to cite a requirement for it.

### Decision 7 — raw series storage replaces the live owner-API read

**Choice:** `WitnessSeries` carries `rawPoints: readonly WitnessSeriesPoint[] | null`, set by `replay-catalog` at build time. The Observatory_App makes no request to IODA, RIPEstat, or any other third-party origin at any point in this spec; a chart with `rawPoints: null` shows the fixed line "Raw series not stored here" with a credit line and a link.

**Reason:** requirements.md's Introduction now states "this version makes no request to any third party: every figure is read from files served by its own origin," and Requirement 22.2 requires no request to any origin other than the app's own. The `data-truth` steering already forbids committing, caching, or re-serving IODA/RIPEstat payloads; the previous owner-API design read them live from the browser instead, which is a third-party request this version no longer makes. Whether a raw series exists for a given event and Family is now a build-time fact `replay-catalog` either does or does not embed, not a runtime capability the browser discovers.
