# Design Document

## Overview

This feature builds `packages/engine`, the pure TypeScript package that turns Witness Observations into a per-zone, per-bin judgement: how likely an outage is, which witnesses support it, how dark the zone is, and whether the cause looks electrical or like an internet-only disruption. Before any of that is trusted it must pass an acceptance gate: it must reproduce the independent reference statistics of `reference/METHOD.md` on the 13 reference events, through `npm run validate`.

The engine has no knowledge of HTTP, the file system, the clock, or any adapter. Every value it needs (time, data, settings, attribution counts) is a function argument. It is nine small recursive pieces (`.kiro/steering/science.md`), each with constant cost and constant memory per update, wired together by one zone/bin update loop. No tenth piece, no smoothing pass, no machine-learning model, no external statistics library.

Three parts, matching the requirements:

1. **The acceptance gate**: `Reference_Statistics`, pure functions reproducing `reference/METHOD.md`, wired to fixtures by `scripts/validate`, checked against `reference/expected.json` and `reference/iberia-witnesses.json`.
2. **The detector**: the nine pieces plus levels, the Episode lifecycle, magnitude and the hindsight re-run.
3. **The properties**: fast-check properties and a hand-computed example for every recursion, living next to the code.

This revision follows the rewritten `science.md` and Decisions 17 to 32 of `requirements.md`. Every hand example was recomputed with throwaway Node scripts outside the engine; the numbers below are those results.

## Research notes

Read before writing this design: `reference/METHOD.md`, `reference/README.md`, `reference/events.json`, `reference/expected.json`, `reference/iberia-witnesses.json`, `reference/onsets-verified.json`, `docs/SOURCES.md`, `fixtures/README.md`, `.kiro/steering/{tech,structure,science,data-truth,privacy}.md`, `packages/adapters/src/types.ts`, `packages/adapters/src/registry/witness-registry.ts` and its test, and the Iberian grid fixtures `fixtures/energy-charts/iberia/{public_power.es.json,frequency.json}` and `fixtures/ree/iberia/demand.json`.

Findings that shape this design:

- The adapter `Zone` type is a plain string (ISO 3166-1 alpha-2, or `<country>-<region>`). The engine declares an equivalent structural `Zone` type and imports nothing from `packages/adapters` (Requirements 1.3, 1.9).
- The registry has `SignalEntry { signal, family }` and `RegistryEntry { id, kind, signals, creditLine, maxAgeSeconds, storable }`. The only change to `packages/adapters` is: add `block: string`, `detects: boolean`, `feedsAttribution: boolean` per family declaration, and move the energy-charts signal `frequency` from family `grid` into family `grid-frequency` (Requirement 30). The `grid` family holds 18 energy-charts signals and the three Red Eléctrica signals `real`, `forecast` and `scheduled`. `forecast` and `scheduled` are plans, not measurements, which matters for the grid weight (see "Attribution design").
- The Iberian onset `assumedOnsetUtc = 2025-04-28T10:33:00Z = 1745836380` is not on a bin boundary: it lies 180 s into the bin that starts at 10:30 UTC (`1745836200`). The first bin entirely after the onset starts at 10:35.
- `fixtures/ree/iberia/demand.json` holds 61 five-minute rows from 08:00 to 13:00 UTC. `public_power.es.json` holds 97 fifteen-minute points for the whole day. `frequency.json` holds 241 one-second points from 10:32:00 to 10:36:00 UTC only, so it has no pre-onset window for a baseline.
- In the energy-charts fixture, `Nuclear` is exactly 3384 MW for every point of the same-day window, so its MAD is 0 and it gives no evidence under the zero-spread rule, although it falls to 0. `Load` is null from 10:30 onwards, so it gives no evidence after the onset (missing, never zero).
- Routing ratios in `reference/expected.json`: 15 of 17 zones have `v4Prefixes`; Cuba and Sri Lanka are null. 14 of the 15 are at or above 0.90; Spain at 0.895 is the only one below.
- Heartbeat cadence, measured at design time for information only (median over devices of each device's median gap between reports before the Iberian onset): Sensor.Community 146 s over 47 locations, WSPR 120 s over 14 receivers. The committed values come from the script of Requirement 37, not from this paragraph.
- `packages/engine/package.json` declares no dependency; `fast-check` is a root dev dependency. `scripts/validate` does not exist yet; the root `npm run validate` is a placeholder.

## Architecture

```mermaid
flowchart TB
    subgraph packages/adapters [packages/adapters, only change: registry]
        REG[Witness_Registry\n+ block, detects, feedsAttribution per family\nfrequency -> grid-frequency]
    end

    subgraph packages/engine [packages/engine, pure, zero deps]
        REFSTATS[Reference_Statistics\nprobe / observatory / routing / control / heartbeat / grid]
        PIECES[Nine recursive pieces\nbaseline, fleet drift, evidence, family dark share,\nlate data, onset, P(outage), attribution, fused dark share]
        LEVELS[Levels, Episode lifecycle, magnitude, hindsight re-run]
        SETTINGS[Detector_Settings: values with kind and provenance]
        STATS[Shared statistics: median, MAD, lgamma, incomplete beta,\nBeta match and quantile, normal tail]
        TYPES[Structural input types and ZoneResult]
        EXPORT[engineStatisticsFor: lookup in the generated\nEngine_Statistics_Table, data-only, tree-shaken]
    end

    subgraph scripts [scripts, Node, impure]
        WIRE[validate/wiring: adapter output -> engine input types]
        DISCOVER[validate/fixture-discovery incl. minus1w/2w/3w]
        SCORE[validate/scoreboard writer]
        CAD[measure-cadence: Cadence_Floor from fixtures]
    end

    subgraph fixtures [fixtures/]
        F1[ripe-atlas incl. minus1w/2w/3w, ioda incl. controls files,\nripestat, sensor-community, wspr,\nenergy-charts, ree]
    end

    subgraph generatedTable [generated by npm run validate, committed]
        TAB[packages/engine/src/generated/\nengine-statistics-table.ts]
    end

    subgraph lab [mcp/outage-lab, unchanged]
        CMP[compare tool: import of @flatline/engine]
    end

    subgraph reference [reference/, read only]
        EXP[expected.json, iberia-witnesses.json,\nevents.json, onsets-verified.json]
    end

    subgraph validation [validation/, generated]
        OUT[scoreboard.json, SCOREBOARD.md]
    end

    F1 --> WIRE
    F1 --> CAD
    CAD --> SETTINGS
    WIRE --> TYPES
    REG -. read as plain data .-> WIRE
    WIRE --> REFSTATS
    WIRE --> PIECES
    EXP -. routes counts, passed as argument .-> PIECES
    REFSTATS --> SCORE
    PIECES --> SCORE
    EXP -. compared against .-> SCORE
    DISCOVER --> WIRE
    SCORE --> OUT
    REFSTATS -. values computed in this run .-> SCORE
    SCORE -- writes --> TAB
    TAB -- imported by --> EXPORT
    EXPORT -- built to dist, resolved by name --> CMP
```

**Dependency rule, checked structurally and by test:**

- `packages/engine` imports nothing from `packages/adapters`, `apps/`, `scripts/` or any Node builtin. `src/boundaries.test.ts` parses every source file of the package with the TypeScript compiler API and fails on any import that is not relative within the package.
- `packages/adapters` changes only in `src/registry/witness-registry.ts` and its test.
- `scripts/validate` is the only place that imports both `@flatline/engine` and `@flatline/adapters`. It reads files, never writes inside `fixtures/` or `reference/`, and takes every onset from `reference/events.json`.
- `packages/engine/src/generated/engine-statistics-table.ts` is the one file inside the Engine that a script writes. It is a data-only module (no function, no side effect) imported by `statistics/engine-statistics.ts` and by nothing else, so the Engine reads no file and stays pure (Requirement 41.6, 41.10). `packages/engine/package.json` declares `"sideEffects": false`, so a Worker or browser bundle that does not call `engineStatisticsFor` leaves the table out (see "The engine statistics export").
- `mcp/outage-lab` is not changed. The Engine never imports it. Only tests under `scripts/validate/` import `loadEntries` and `compareValues` from it, to check that the lab and the Validator agree (Requirement 41.14).
- `scripts/measure-cadence.ts` reads the committed heartbeat fixtures and writes the Cadence_Floor values into the Detector_Settings with the names of the files used (Requirement 37).
- `docs/METHOD.md` is hand-written prose that cites generated figures by file and field and types no statistical figure (Requirement 33.2).

## Module layout

```
packages/engine/
  package.json                         no dependencies
  tsconfig.json
  src/
    index.ts                           public re-exports only
    types/
      zone.ts                          Zone, BlockId, FamilyId
      fact.ts                          Fact, Unit, Certainty
      witness.ts                       WitnessDescriptor, observations, Bin
      zone-result.ts                   ZoneResult and its non-Fact fields
      errors.ts                        EngineError, EngineResult
    settings/
      detector-settings.json           the one committed settings file
      settings.ts                      DetectorSettings type, loader, derived values
      settings-hash.ts                 canonical JSON + FNV-1a
      settings.test.ts                 kinds, derived formulas, hash literal
    boundaries.test.ts
    stats/
      median.ts                        median, mad
      gamma.ts                         lgamma (Lanczos)
      incomplete-beta.ts               ln I and ln(1 - I) by continued fraction
      beta.ts                          betaMeanVariance, betaMatch, betaQuantile
      normal.ts                        lnUpperTail, lnPhiDifference
    reference-statistics/              Part 1: the acceptance gate
      probe.ts  observatory.ts  routing.ts  control.ts  heartbeat.ts  grid.ts
      earlier-weeks.ts                 Requirement 38: zones of an earlier-week window
      flatten.ts                       typed results -> lab names and kinds (Requirement 41)
    statistics/
      engine-statistics.ts             engineStatisticsFor, lookup only
    generated/
      engine-statistics-table.ts       written by npm run validate; data only
    baseline/
      baseline.ts                      hour-of-week, same-day, widening
      fleet-drift.ts                   EWMA, frozen in an Episode
    evidence/
      device-evidence.ts               Requirement 13 formula, pooled p0
      heartbeat-silence.ts             Gap_Ring, Usual_Interval, silence
      level-evidence.ts                Kalman on Level_Deviation, gate, Evidence
    dark-share/
      family-dark-share.ts             windowed Beta-Binomial, memory cut
      interval.ts                      Beta match, 5th/95th percentile, widening
      fused-dark-share.ts              memoryless information-form combination
    late-data/
      late-window.ts                   L-bin ring, snapshot, replay
    onset/
      cusum.ts                         capped CUSUM, block statistic, threshold
    p-outage/
      hidden-markov.ts                 two-state forward step, block evidence
    attribution/
      sprt.ts                          absorbing sequential test
      weights.ts                       grid weights, routes weight from counts
    levels/
      episode.ts                       open, close, recovering label
      levels.ts                        watch / confirmed, kind label
      magnitude.ts                     log10 person-hours
    hindsight/
      hindsight.ts                     re-run of the same update loop
    zone-update.ts                     one zone, one bin (Update order)

scripts/
  validate/
    main.ts  wiring.ts  fixture-discovery.ts  scoreboard.ts  benchmark.ts
    ioda-controls.ts                   select one country from a multi-country response
    calibration.ts                     calibration and measurement window lists, factor
    control-accounting.ts              blocks-with-data strata, false alarms, confirmed list
    statistics-table-writer.ts         writes the generated Engine_Statistics_Table
  fixtures-fetch/
    main.ts  run.ts                    adds the controls jobs and a per-request timeout
  measure-cadence.ts                   Cadence_Floor from committed fixtures
  measure-cadence.test.ts              re-measures and compares (Requirement 37.2)

docs/METHOD.md                         prose, generated figures cited by field
```

## Public types

All types are declared structurally in `packages/engine/src/types/`. `scripts/validate` maps adapter output into them.

```ts
// types/zone.ts
export type Zone = string;          // "ES" or "ES-CN"
export type FamilyId = string;      // e.g. "ripe-atlas-probes"
export type BlockId = string;       // e.g. "atlas"

// types/witness.ts
export type Bin = number;           // UTC epoch seconds, divisible by 300

export interface WitnessDescriptor {
  readonly family: FamilyId;
  readonly block: BlockId;
  readonly detects: boolean;
  readonly feedsAttribution: boolean;
  readonly sourceIds: readonly string[];   // ascending
  readonly maxAgeSeconds: number;
  readonly creditLine: string;
}

export interface DeviceObservation {
  readonly kind: "device";
  readonly family: FamilyId;
  readonly zone: Zone;
  readonly bin: Bin;
  readonly n: number;                      // devices expected
  readonly silentDeviceIds: readonly string[]; // distinct ids, so a device counts once
}

export interface HeartbeatReport {
  readonly family: FamilyId;
  readonly zone: Zone;
  readonly deviceId: string;
  readonly source: string;                 // key of the Cadence_Floor
  readonly t: number;                      // report time, UTC epoch seconds
}

export interface LevelObservation {
  readonly kind: "level";
  readonly family: FamilyId;
  readonly signal: string;                 // e.g. "real", "Load"
  readonly zone: Zone;
  readonly bin: Bin;
  readonly value: number | null;           // null = source did not publish
}

export interface RoutesObservation {
  readonly kind: "routes";
  readonly family: FamilyId;               // "routing"
  readonly zone: Zone;
  readonly bin: Bin;
  readonly ratio: number | null;           // latest min(post)/median(pre)
}

/** Counts read by code from reference/ or fixtures/ (Requirement 19.11). */
export interface AttributionCounts {
  readonly routesIntactGivenPower: number;
  readonly routesNotIntactGivenPower: number;
  readonly routesIntactGivenInternet: number | null;    // null = no reference case
  readonly routesNotIntactGivenInternet: number | null;
  readonly countedFrom: readonly string[];               // file names
}

// types/fact.ts
export type Unit =
  | "probability" | "share" | "count" | "log10 person-hours"
  | "hertz" | "megawatts" | "seconds" | "ratio"
  | "zone-hours" | "events" | "alarms per 1,000 zone-hours";   // Scoreboard figures (Requirement 40.10)
export type Certainty = "official" | "measured" | "inferred" | "reference";

export interface Fact {
  readonly value: number;
  readonly unit: Unit;
  readonly sourceId: readonly string[];
  readonly observedAt: Bin;
  readonly retrievedAt: number;
  readonly certainty: Certainty;
}

// types/zone-result.ts
export type BaselineKind = "hour_of_week" | "same_day";
export type Kind = "electrical" | "internet_disruption" | "undetermined";
export type Level = "none" | "watch" | "confirmed";

export interface IntervalFact {
  readonly lower: Fact | null;             // null = unbounded (Requirement 22.3)
  readonly upper: Fact;
  readonly intervalWidened: boolean;       // not a Fact
  readonly fullRangeNoBetaFit: boolean;    // Requirement 15.9 / 20.10
}

export interface ZoneResult {
  readonly zone: Zone;
  readonly bin: Bin;
  readonly pOutage: Fact;                  // no interval
  readonly level: Level;
  readonly alert: boolean;
  readonly episode: { readonly open: boolean; readonly openedAt: Bin | null; readonly recovering: boolean };
  readonly kind: Kind | null;              // null at Level "none"
  readonly kindLabel: string | null;
  readonly fusedDarkShare: Fact;
  readonly fusedDarkShareInterval: IntervalFact;
  readonly familyDarkShares: Readonly<Record<FamilyId, { mean: Fact; interval: IntervalFact }>>;
  readonly magnitude: Fact | null;
  readonly magnitudeInterval: IntervalFact | null;
  readonly magnitudeCalibration: "calibrated" | "uncalibrated" | null;
  readonly magnitudeMissingReason: "population_missing" | "zero_dark_share" | null;
  readonly attribution: {
    readonly kind: Kind;
    readonly statistic: number;
    readonly lowerThreshold: number;
    readonly upperThreshold: number;
    readonly decidedAt: Bin | null;
    readonly attributionCalibration: "calibrated" | "uncalibrated";
  };
  readonly provisional: boolean;
  readonly hindsight: boolean;             // true only on a Hindsight_Curve point
  readonly baselines: Readonly<Record<FamilyId, { kind: BaselineKind; weeks: number }>>;
  readonly witnesses: {
    readonly used: readonly FamilyId[];
    readonly stale: readonly FamilyId[];
    readonly unreachable: readonly FamilyId[];
    readonly noBaseline: readonly FamilyId[];
    readonly baselineTooShort: readonly FamilyId[];
    readonly noSpread: readonly FamilyId[];
    readonly routesStatus: "intact" | "not_intact" | "no_data";
  };
  readonly note: "No witnesses here" | null;
  readonly disagreements: readonly { families: readonly [FamilyId, FamilyId]; a: Fact; b: Fact }[];
  readonly creditLines: readonly string[];
  readonly supportingFamilies: readonly FamilyId[];
  readonly supportingBlocks: readonly BlockId[];
}

// types/errors.ts
export type EngineError =
  | { readonly code: "non_finite_input"; readonly path: string }
  | { readonly code: "duplicate_family"; readonly family: FamilyId }
  | { readonly code: "incomplete_descriptor"; readonly family: FamilyId; readonly missing: readonly string[] }
  | { readonly code: "unknown_family"; readonly family: FamilyId }
  | { readonly code: "too_late"; readonly family: FamilyId; readonly bin: Bin };

export type EngineResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: EngineError };
```

`level`, `alert`, `episode`, `kind`, `provisional`, `hindsight`, `baselines`, `intervalWidened`, `fullRangeNoBetaFit` and `attributionCalibration` are not Facts. Every output map is a plain `Record`, so results and state use only numbers, strings, booleans, nulls, arrays and plain objects (Requirement 1.7).

## Components and Interfaces

| Component | Module(s) | Public interface (summary) | Consumed by |
| --- | --- | --- | --- |
| Statistics primitives | `stats/*.ts` | `median`, `mad`, `lgamma`, `lnIncompleteBeta(x, a, b): { lnI, lnOneMinusI }`, `betaMeanVariance`, `betaMatch`, `betaQuantile`, `lnUpperTail(z)`, `lnPhiDifference(z, D)` | Pieces 1, 3, 4, 9 |
| Reference statistics | `reference-statistics/*.ts` | `probeStatistic`, `observatoryStatistic`, `routingStatistic`, `controlStatistic`, `settingsTable`, `heartbeatStatistic`, `gridStatistic`, `frequencyStatistic`, `earlierWeekZones`, `earlierWeeksSummary`, `flattenStatistics` | `scripts/validate` only |
| Engine statistics export | `statistics/engine-statistics.ts`, `generated/engine-statistics-table.ts` | `engineStatisticsFor(eventId, statistic)`, a lookup that reads no file | `mcp/outage-lab` (`compare`), through the package root |
| Baseline | `baseline/*.ts` | `hourOfWeekBaseline(values, weeks, settings)`, `sameDayBaseline(points, bin, window, settings)`, `pooledSilenceRate(silent, devices)`, `updateFleetDrift(previous, size, settings)` | Update steps 3 and 5 |
| Evidence | `evidence/*.ts` | `deviceEvidence(n, k, p0)`, `heartbeatCounts(devices, bin, settings): { n, k }`, `levelStep(state, deviation, settings): { state, z, evidence, gated }` | Steps 6 and 11 |
| Family dark share | `dark-share/family-dark-share.ts`, `interval.ts` | `updateFamilyDarkShare(window, k, n, cut, settings)`, `darkShareInterval(mean, variance, settings): IntervalFact-shaped` | Steps 10 and 12 |
| Late data | `late-data/late-window.ts` | `recordObservation(window, observation)`, `advanceWindow(window, bin)` | Step 4 |
| Onset | `onset/cusum.ts` | `cusumStep(previous, evidence, cap)`, `blockStatistic(values, weights)`, `onsetThreshold(settings)`, `onsetBin(history)` | Steps 7 and 9 |
| P(outage) | `p-outage/hidden-markov.ts` | `blockWeights(families)`, `zoneEvidence(perFamily, blocks)`, `transitions(settings): { pIn, pOut }`, `forwardStep(p, E, pIn, pOut)` | Step 8 |
| Episode | `levels/episode.ts` | `episodeStep(state, onsetStatistic, threshold, pOutage, fusedDarkShare)` | Step 9 |
| Attribution | `attribution/*.ts` | `gridWeight(levelEvidenceBySignal, settings)`, `routesWeight(observation, counts, settings)`, `sprtStep(state, weight, thresholds)` | Step 11 |
| Fused dark share | `dark-share/fused-dark-share.ts` | `fuseDarkShare(perFamily, blockOf): { mean, variance }` | Step 12 |
| Levels and magnitude | `levels/levels.ts`, `levels/magnitude.ts` | `computeLevel(episode, blockStatistics, settings)`, `kindLabel(level, kind)`, `magnitude(population, share, interval, hours, official?)` | Step 13 |
| Hindsight | `hindsight/hindsight.ts` | `hindsightCurve(storedObservations, initialState, settings)` | After an Episode closes |
| Orchestration | `zone-update.ts` | `updateZone(descriptors, observations, settings, counts, bin, retrievedAt, priorState): EngineResult<{ result; state }>` | `scripts/validate`, later `apps/worker` |
| Settings | `settings/*.ts` | `loadSettings(json): EngineResult<DetectorSettings>`, `hashSettings(json): string` | Everything; Scoreboard |

`zone-update.ts` is the only module that calls across components. Every other module is a pure function testable on its own, which is what lets each hand example below be a direct unit test of one function.

## Data Models

### DetectorSettings

One committed file, `packages/engine/src/settings/detector-settings.json`, shape:

```ts
type SettingKind = "derived" | "measured" | "assumption";
interface SettingEntry<T = number> {
  readonly value: T;
  readonly kind: SettingKind;
  readonly formula?: string;        // derived: target and formula
  readonly measuredFrom?: readonly string[]; // measured: committed files
  readonly measuredBy?: string;     // measured: script
  readonly meaning?: string;        // assumption: one sentence
}
interface DetectorSettingsFile {
  readonly version: number;         // metadata, not a detector number
  readonly settings: Readonly<Record<string, SettingEntry<unknown>>>;
}
```

The full field list is in "The settings file" below.

### EngineState (serialisable, round-trips through JSON, Requirement 24)

This replaces the first draft of `EngineState` with the shape that piece 1 (memory keyed by the Family's Baseline_Slot, one hour unless declared shorter), piece 2 (one EWMA number, frozen while an Episode is open), piece 3c (Kalman `x`/`P`, a gate and a freeze, with no RTS pass anywhere in the state or the pieces), piece 4 (a 5-share window feeding a one-look Jeffreys posterior, not an accumulator with a forgetting factor) and piece 6 (a capped CUSUM with no drift term) actually need. There is no third Markov state, no `detectionThreshold`, no clamp or epsilon on `p0`, and no cap on the Evidence of a small `n`.

```ts
export interface LevelSignalState {
  readonly x: number;                  // filtered deviation, spread units
  readonly p: number;                  // its variance (the posterior variance of the last committed step)
  // No gate counter: how long a shift stays beyond the gate follows from the growth of p alone (Piece 3c).
}

export interface SlotWeek {
  // One earlier week of one slot (Piece 1). Level_Family: c = median of the slot's Bin values, h = their MAD
  // (raw). Device_Family: c = median devices per Bin (divided by that week's Fleet_Drift), silent = sum of
  // silent over the slot's Bins, devicesSum = sum of devices over the slot's Bins (null when the slot is one Bin,
  // then devicesSum = c).
  readonly c: number;
  readonly h: number | null;
  readonly silent: number | null;
  readonly devicesSum: number | null;
}

export interface SlotRing {
  // up to baselineWeeksMax (8) entries for one slot of the week, oldest dropped, most recent last.
  readonly weeks: readonly SlotWeek[];
}

export interface FamilyZoneState {
  // slot index (0 .. 168 × 3600 ÷ baselineSlot − 1, counted from Monday 00:00 UTC) -> SlotRing, sparse
  readonly slots: Readonly<Record<string, SlotRing>>;
  readonly sameDayWindow: readonly { readonly t: number; readonly v: number; readonly silent?: number }[]; // bounded by the window length of the Family's Same_Day_Baseline
  readonly fleetDrift: number | null;                           // Piece 2, one EWMA value, frozen while an Episode is open
  readonly darkShareWindow: readonly number[];                  // Piece 4: last <= M (5) observed shares k/n since the last cut
  readonly cusum: number;                                       // Piece 6, capped at 2 x onsetThreshold, no drift term
  readonly cusumLastZeroBin: Bin | null;
  readonly level?: Readonly<Record<string, LevelSignalState>>;  // Piece 3c, per signal (a Family may carry several signals)
  readonly gapRings?: Readonly<Record<string, { readonly gaps: readonly number[]; readonly last: number }>>; // heartbeat devices, keyed by device id
}

export interface EngineState {
  readonly byZone: Readonly<Record<Zone, {
    readonly byFamily: Readonly<Record<FamilyId, FamilyZoneState>>;
    readonly pOutage: number;                                   // two-state forward probability, no third state
    readonly episode: {
      readonly open: boolean;
      readonly openedAt: Bin | null;
      readonly reachedHalf: boolean;          // P(outage) >= 1/2 since opening (Requirement 36.2)
      readonly peakFusedDarkShare: number;    // for the Recovering_Label, Requirement 18.11
      readonly belowThresholdSinceClose: boolean;
      readonly quietBins: number;             // consecutive Bins with Onset_Statistic below threshold while P(outage) has never reached 1/2 (Requirement 36.7)
      readonly frozenBaselines: Readonly<Record<FamilyId, unknown>> | null; // the slots/sameDayWindow snapshot taken at openedAt
      readonly frozenFleetDrift: Readonly<Record<FamilyId, number>> | null;
    };
    readonly attribution: { readonly statistic: number; readonly decidedKind: Kind | null; readonly decidedAt: Bin | null; readonly routesAdded: boolean }; // statistic is held at the threshold once decided (absorbing)
    readonly lateWindow: { readonly bins: readonly Bin[]; readonly observations: readonly unknown[]; readonly snapshot: unknown }; // one per Zone, not per Family (see "Could not decide")
  }>>;
}
```

Every field is a finite number, string, boolean, null, array or plain object. No `Map` or `Set`, so `JSON.parse(JSON.stringify(state))` is deep-equal to `state` (Requirement 24.3).

The following were in an earlier draft of this design and are not part of the corrected model; none of them appears in `EngineState`, in any module signature, or in the Detector_Settings: a third hidden-Markov state or a "recovering" state (Decision 26 — it is a label, not a state); `cusumDrift` (Decision 25 — the CUSUM has no drift term); `detectionThreshold` (Decision 29 — Watch is the Onset_Statistic crossing its own threshold, Confirmed needs the Block_Threshold); a forgetting factor on the dark share (Decision 24 — the window of piece 4 holds raw shares, not a decayed accumulator); the Rauch–Tung–Striebel smoother (Decision 30 — hindsight re-runs the live recursions, it does not smooth them); `fusionCovarianceIntersectionWeight` and `fusionProcessNoiseBump` (Decision 28 — fusion is memoryless and has no process noise to bump); a cap on the Evidence of a small `n` (Decision 22, Requirement 13.11 — the weakness of small `n` comes from the formula alone); and a clamp or epsilon on `p0` (Requirement 13.15 — `p0` is `(silent + 0.5) / (devices + 1)` with no floor).

## Statistics primitives

### Log gamma and log Beta

`lgamma` uses the Lanczos approximation with `g = 7` and nine coefficients (the published constant table; mathematical constants of an algorithm are not detector settings). It returns `ln Γ(x)` for `x > 0` with relative error near `1e-15`. `lnBeta(a, b) = lgamma(a) + lgamma(b) - lgamma(a + b)`. The log binomial mass is `lgamma(n+1) - lgamma(k+1) - lgamma(n-k+1) + k ln p + (n-k) ln1p(-p)`, which cannot overflow for `n` up to 100,000 because no factorial is formed (Requirement 3.3).

### Regularised incomplete beta, in both tails

`lnIncompleteBeta(x, a, b)` returns `ln I_x(a, b)` and `ln(1 - I_x(a, b))` without cancellation:

1. Prefactor in logs: `L = a ln x + b ln(1 - x) - lnBeta(a, b)`.
2. If `x < (a + 1) / (a + b + 2)`, evaluate the continued fraction `CF(a, b, x)` by the modified Lentz method and set `ln I = L + ln(CF / a)`; then `ln(1 - I) = ln1p(-exp(ln I))`.
3. Otherwise use the symmetry `1 - I_x(a, b) = I_{1-x}(b, a)`: `ln(1 - I) = L + ln(CF(b, a, 1 - x) / b)` and `ln I = ln1p(-exp(ln(1 - I)))`.

The continued fraction has terms `d_{2m+1} = -(a + m)(a + b + m) x / ((a + 2m)(a + 2m + 1))` and `d_{2m} = m (b - m) x / ((a + 2m - 1)(a + 2m))`. Lentz stops when a step changes the value by less than the tolerance `incompleteBetaTolerance` (`1e-15`) or after `incompleteBetaMaxIterations` (`10,000`, never reached in practice; exceeding it is reported as a non-finite result and becomes a typed error).

**Cost.** The number of iterations grows roughly with `√max(a, b)` near the centre of the distribution and falls fast in the tails. Measured with the reference implementation: `n = 10, k = 4, p0 = 0.1` takes 5 iterations; `n = 1000, k = 100, p0 = 0.1` takes 26; `n = 100,000, k = 10,000, p0 = 0.1` (the worst case, at the mean) takes 121; `n = 100,000, k = 10,500, p0 = 0.1` takes 22. Each iteration is about 20 floating-point operations, so the worst device evidence is a few thousand operations, independent of history.

Literal checks (Requirement 3.8): `I(0.3; 1, 11) = 1 - 0.7¹¹ = 0.98022673`, and `I(0.1; 5, 7) = 0.002750964`, which equals `P(Bin(11, 0.1) >= 5)` summed directly: `1 - (0.313811 + 0.383546 + 0.213081 + 0.071027 + 0.015783) = 0.002751`.

### Normal tail and the difference of two Φ values

`lnUpperTail(z) = ln Q(z)` with `Q(z) = 1 - Φ(z)`:

- `0 <= z < 3`: `Q(z) = (1 - erf(z/√2)) / 2` with the Maclaurin series of `erf` (no cancellation, since `Q >= 0.00135` here).
- `z >= 3`: the continued fraction of the Mills ratio, `Q(z) = φ(z) / (z + 1/(z + 2/(z + 3/(z + …))))`, by Lentz, in logs: `ln Q(z) = -z²/2 - ln √(2π) - ln(CF)`. This keeps full relative accuracy deep in the tail (`Q(14) = 7.7935e-45`).
- `z < 0`: `ln Q(z) = ln1p(-exp(ln Q(-z)))`.

`lnPhiDifference(z, D) = ln(Φ(z + D) - Φ(z))` for `D > 0`:

- `z >= 0` (both points in the upper tail): `Φ(z + D) - Φ(z) = Q(z) - Q(z + D)`, so `ln Q(z) + ln1p(-exp(ln Q(z + D) - ln Q(z)))`.
- `z + D <= 0` (both in the lower tail, by symmetry `Φ(-u) = Q(u)`): `Q(-z - D) - Q(-z)`, so `ln Q(-z - D) + ln1p(-exp(ln Q(-z) - ln Q(-z - D)))`.
- otherwise (straddling 0): `1 - Q(z + D) - Q(-z)`, where both tails are at most one half, so `ln1p(-(Q(z + D) + Q(-z)))` has no catastrophic cancellation.

Literal checks (Requirement 3.7), recomputed with a throwaway script that implements the branches above:

- `z = 4, D = 10`, upper-tail branch: `Q(4) = 3.167124e-5` and `Q(14) = 7.7935e-45`, so `Φ(14) - Φ(4) = Q(4) - Q(14) = 3.167124e-5`. The relative difference from `Q(4)` is about `2.5e-40`, far below the `1e-4` that Requirement 3.7 allows.
- `z = -4, D = 10`, straddling branch: `Q(6) = 9.866e-10` and `Q(4) = 3.167124e-5`, so `Φ(6) - Φ(-4) = 1 - Q(6) - Q(4) = 0.99996833`, which is `0.99997` to five decimals.

The test writes `3.167124e-5` and `0.99997` as literals.

## The nine pieces, part 1

This section covers pieces 1 to 5 of `science.md`. Each piece gives its state, its update, its cost and memory, and the hand example that becomes its unit test. Every number in the examples was recomputed with throwaway Node scripts outside the engine. Settings named here appear as `settingName`; the full table with kinds is in "The settings file".

Notation: `t` is the start of the Bin being scored, `w` the number of earlier weeks that exist, `s` a Baseline_Spread, `p0` a Baseline_Silence_Rate.

### Piece 1: Baseline

**Slot.** The slot of the week is one hour for every Family unless the registry declares a shorter `baselineSlot` (Decision 38, Requirement 30.8). Only `radio` does, with 300 s, because its receiver counts dip at the top of every hour and the dip must be compared with the same dip (Requirement 11.12). The slot of a Bin is counted in UTC from Monday 00:00 (Requirement 43.1):

```
slotsPerWeek = 168 × 3600 ÷ baselineSlot                  168 for one hour, 2016 for 300 s
slot(t)      = floor(((t - 345,600) mod 604,800) ÷ baselineSlot)
```

`345,600` is the number of seconds from the epoch (a Thursday) to the first Monday, 1970-01-05. Check: `t = 1745836500` (Monday 2025-04-28 10:35 UTC) gives `(1745836500 - 345,600) mod 604,800 = 38,100`, that is 38,100 s after Monday 00:00, so hourly slot `floor(38,100 / 3600) = 10` and 5-minute slot `38,100 / 300 = 127`. Two Bins share a slot exactly when they are a whole number of weeks apart (for the hourly slot, also when they are in the same hour of the week: twelve Bins share one slot).

**State per Family, Zone and slot.** A ring of up to `baselineWeeksMax` (8) earlier weeks of that slot, each one a `SlotWeek` ("Data Models"). An hour holds twelve Bins, so one number per week would lose the Bin-to-Bin noise inside the hour, and a standardised deviation of a single Bin would then come out about √12 times too large. A week of a slot therefore keeps two numbers for a Level_Family and three for a Device_Family:

| Family kind | Stored for one week of one slot | Numbers |
| --- | --- | --- |
| Level_Family | `c` = median of the slot's Bin values, `h` = their MAD (raw, not scaled) | 2 |
| Device_Family, slot of one hour | `c` = median devices per Bin divided by that week's Fleet_Drift, `devicesSum`, `silent` = sums over the hour's Bins | 3 |
| Device_Family, slot of one Bin (`radio`) | `c` = devices divided by Fleet_Drift, `silent` | 2 |

A week is written when its slot has ended, and only if at least `min(sameDayMinBins, Bins in the slot)` of the slot's Bins have a non-null value. The Bin being scored never sees its own slot of the current week (Requirement 11.11). A missing week is absent, not zero. How many numbers this stores is in "Cost and memory".

**Hour_Of_Week_Baseline**, used when `w >= baselineMinWeeks` (2):

```
m         = median over weeks of c
s_between = 1.4826 × MAD over weeks of c
s_within  = 1.4826 × median over weeks of h        (0 when the slot is one Bin)
s         = sqrt( (widen(w) × s_between)² + s_within² )
widen(w)  = sqrt((1 + π / (2w)) / (1 + π / 16))
```

`1.4826 = 1 / Φ⁻¹(3/4)` makes the MAD estimate the standard deviation of normal data. The two parts answer two questions: `s_between` is how much the level of the same hour moves from one week to the next, and `s_within` is how much a single Bin moves around its hour. A Bin is one draw from both, so `s` is their quadrature sum. `widen` is derived, not chosen, and applies to the between-week part only, because only the median of `w` weekly values is uncertain with `w`: that median has a variance of about `π σ² / (2w)`, so the predictive variance of a new value is `σ² (1 + π / (2w))`. The rule is normalised so that `widen(8) = 1`, which is what Requirement 11.3 asks ("widen where fewer than 8 weeks exist"). Values: `widen(2) = 1.2216`, `widen(3) = 1.1285`, `widen(4) = 1.0789`, `widen(6) = 1.0270`. For a Device_Family the expected devices are `n̂ = median(c) × F_now` (each `c` is already divided by the Fleet_Drift of its week), and `p0 = (Σ silent + 0.5) / (Σ devicesSum + 1)` over the stored weeks of that slot (with `devicesSum = c` for a one-Bin slot).

**Same_Day_Baseline**, used when `w < 2`. The window is the one that `reference/METHOD.md` uses for the statistic of that Family, with `t` in the place of the onset, cut to the part before `t` (Requirement 11.11 wins over the glossary for the probe window, see "Inconsistencies found"):

| Family | Same-day window |
| --- | --- |
| `ioda-*`, `routing`, `grid`, `grid-frequency` | `[t - 5 h, t - 30 min)` |
| `citizen-sensors`, `radio` | `[t - 60 min, t)` |
| `ripe-atlas-probes` | `[t - 5 h, t)`, the pre-onset part of the Event_Window, as 5-minute Bins |

The window keeps only the data that exists. Nothing before the first recorded point is invented (Requirement 11.5). The output always carries `baselines[family] = { kind, weeks }`, with `weeks = 0` for `same_day`.

**Minimum of 4 bins** (`sameDayMinBins`, Decision 18). With fewer than 4 non-null values in the window the Family gives no Evidence and is listed as "baseline too short". The reason: with 2 or 3 values the MAD is the smallest deviation from the median, which is zero as soon as two values tie and badly underestimates the spread otherwise; from 4 values on, the MAD is the mean of two central deviations. The same 4 is the minimum number of gaps of a Known_Rhythm, so the settings hold one small-sample floor. A Family with no window at all is listed as "no baseline" (Requirement 11.8).

**Freeze.** While an Episode is open in the Zone, no value enters the slot rings and the same-day window stops sliding: the Baseline of the opening Bin is reused until the Episode closes (Requirement 11.10). Without the freeze the same-day window would take in the drop 30 minutes after the onset.

**Cost and memory.** Each Bin reads one slot (at most 8 weeks) or one window (at most 60 values) and computes a median and a MAD of that bounded list. Memory per Family and Zone is constant in time. The numbers stored are counted per signal for a Level_Family and per Family for a Device_Family, as `slots × 8 weeks × numbers per week`:

| Witness (registry) | Kind | Slot | Slots | Numbers per week | Numbers stored |
| --- | --- | --- | --- | --- | --- |
| `ripe-atlas-probes` | device | 1 h | 168 | 3 | 4,032 |
| `citizen-sensors` | device | 1 h | 168 | 3 | 4,032 |
| `ioda-active-probing`, `ioda-telescope`, `ioda-search-traffic` | level, 1 signal each | 1 h | 168 | 2 | 2,688 each, 8,064 for the three |
| `routing` (v4 prefixes) | level, 1 signal | 1 h | 168 | 2 | 2,688 |
| `grid`: `Load` and `real` (the two evidence signals) | level, 2 signals | 1 h | 168 | 2 | 2,688 each, 5,376 for the two |
| `grid-frequency` (the per-bin extreme of "Frequency", see 3c) | level, 1 signal | 1 h | 168 | 2 | 2,688 |
| Subtotal, all Families except `radio` | | | | | **26,880** |
| `radio` | device | 5 min | 2016 | 2 | **32,256** |
| **Total, a Zone with all nine Families** | | | | | **59,136** |

The arithmetic: `168 × 8 × 3 = 4,032`, `168 × 8 × 2 = 2,688`, seven level signals `7 × 2,688 = 18,816`, two hourly device Families `2 × 4,032 = 8,064`, `18,816 + 8,064 = 26,880`, and `2016 × 8 × 2 = 32,256` for `radio`. The shorter slot costs eight times the hourly figure (`32,256 / 4,032`), and `radio` alone is 55 % of the total. Generation signals (`Nuclear`, `Solar`, `Wind onshore`, `Fossil gas`) are shown and not weighed, so they have no baseline and store nothing (Requirement 42.1). A Zone with fewer Families stores less: only the Families that have Witnesses in the Zone have a ring.

**State budget.** Design sets the budget for the baseline rings at 64,000 numbers per Zone. The full set uses 59,136 (92 %), and 26,880 (42 %) without `radio`, so a Zone with all nine Families stays inside the budget with 4,864 numbers to spare. The figure comes from a measurement in Node of `JSON.parse` and `JSON.stringify` on 47,040 numbers written with three decimals: 447,819 bytes, 0.85 ms to parse and 2.26 ms to stringify. Scaled to 59,136 numbers that is about 1.1 ms and 2.8 ms, about 0.56 MB. This is a Node proxy, not a Worker figure, and it is why `apps/worker` must not read and write the rings of many Zones in one 10 ms invocation. The rings change once per slot, so a later spec can keep them in a row of their own. The budget does not cover the gap rings of heartbeat devices (10 numbers per device), which grow with the number of devices in a Zone.

**Requirement 43.2 and the ring.** Requirement 43.2 says to store "one median and one spread" per slot. A median and a MAD of 8 weekly numbers cannot be updated when the oldest week leaves, so the engine stores the ring of weekly numbers and computes the median and the spread from it. The figures above count the ring.

**Hand examples** (`baseline.test.ts`):

- Eight weeks of one slot, `c = [196, 198, 190, 201, 199, 197, 150, 200]`. Sorted, the central pair is 197 and 198, so the median is 197.5. The absolute deviations sorted are `[0.5, 0.5, 1.5, 1.5, 2.5, 3.5, 7.5, 47.5]`, so the MAD is `(1.5 + 2.5) / 2 = 2.0` and `s_between = 1.4826 × 2.0 = 2.9652`. The chronic week (150) moves neither figure much, which is the CN and IR artefact case. With `h = [3, 2, 3, 4, 3, 2, 3, 3]`, the median of `h` is 3, `s_within = 1.4826 × 3 = 4.4478`, and `s = sqrt(2.9652² + 4.4478²) = 5.3456`.
- Three weeks `c = [196, 198, 190]`, `h = [3, 3, 3]`: median 196, deviations `[0, 2, 6]`, MAD 2, `s_between = 2.9652`, `widen(3) = 1.1285`, `s_within = 4.4478`, `s = sqrt((1.1285 × 2.9652)² + 4.4478²) = sqrt(3.3463² + 4.4478²) = 5.5660`, kind `hour_of_week`, weeks 3.
- One week only: kind `same_day`, weeks 0.
- Same-day window on the Iberian fixture: for the Red Eléctrica `real` signal and `t = 2025-04-28T10:35Z` (`1745836500`), the window `[05:35, 10:05)` holds the 25 rows from 08:00 to 10:00, because the fixture starts at 08:00. Median 27,576 MW, MAD 423 MW, `s = 627.14` MW. The value at 10:35 is 1,785 MW, a Level_Deviation of `(1785 - 27576) / 627.14 = -41.12`.

### Piece 2: Fleet drift

**State.** One number `F` per Device_Family and Zone: the smoothed size of the fleet (devices in the population). Level_Families have no fleet and no drift.

**Update**, once per Bin with an observed size `S`:

```
F ← F + λ (S - F)          when no Episode is open
F ← F                       while an Episode is open
λ = 1 - 2^(-1 / (fleetDriftHalfLifeWeeks × 2016))
```

`fleetDriftHalfLifeWeeks` is an assumption (4 weeks: half of a change in fleet size is followed within a month). It gives `λ = 8.5952e-5` per Bin. The first Bin sets `F = S`. The weekly values of piece 1 are stored divided by the `F` of their Bin, so the baseline follows the fleet and not the calendar.

**Cost and memory.** One multiply-add, one number.

**Hand example** (`fleet-drift.test.ts`): `F = 100`, size steps to 110 and stays. After one Bin, `F = 100 + 8.5952e-5 × 10 = 100.000860`. After one week (2016 Bins), the closed form is `F = 110 - 10 × 2^(-1/4) = 101.5910`, and the loop gives the same to 10 digits. With an Episode open for those Bins, `F` stays at 100.

### Piece 3: Evidence

Only Detecting_Families give Evidence (Requirement 13.14). A Family that is stale, unreachable, "no baseline", "baseline too short" or "no spread" gives 0 for that Bin.

#### 3a. Device Witnesses

**Formula** (Decision 22). Under "normal" each of `n` devices is silent with probability `p0`. Under "outage" a dark share `d ~ U[0, 1]` comes on top, so a device is silent with `p0 + d (1 - p0)`. Integrating over `d`:

```
P(k | outage) = (1 - I(p0; k + 1, n - k + 1)) / ((n + 1)(1 - p0))
E = ln P(k | outage) - ln Binomial(k; n, p0)
p0 = (Σ silent + 0.5) / (Σ devices + 1)       over the baseline bins, pooled over the Family
```

`ln(1 - I)` is taken from `lnIncompleteBeta(...).lnOneMinusI`, never as `ln(1 - I)` after the fact. The throwaway check showed why: for `k = 0, n = 7, p0 = 0.9`, forming `1 - I` from `I` loses eight digits (`-2.0794415367` instead of `-ln 8 = -2.0794415417`). `p0` has no clamp and no epsilon. It cannot be 0 or 1 because of the 0.5 terms.

**Why it never falls when `k` rises.** `P(k | outage) / Binomial(k; n, p0)` is the average over `p ∈ [p0, 1]` of `(p / p0)^k ((1 - p) / (1 - p0))^(n - k)`. Each term grows with `k` because `p >= p0`, so the average grows too.

**`k = 0`.** `1 - I(p0; 1, n + 1) = (1 - p0)^(n + 1)` and `Binomial(0; n, p0) = (1 - p0)^n`, so `E = -ln(n + 1)` for every `p0` (Requirement 13.16). A small `n` gives weak evidence on both sides, with no cap (Requirement 13.11).

**Counting `k`.** `k` is the number of distinct device ids with a down event in the Bin, so a probe that disconnects three times counts once (Requirement 13.3). `n = 0` gives `E = 0`.

**Hand examples** (`device-evidence.test.ts`):

| Case | Working | Evidence |
| --- | --- | --- |
| 0 of 10, `p0 = 0.3` | `-ln 11` | `-2.398` |
| 4 of 10, `p0 = 0.1` | `1 - I(0.1; 5, 7) = 1 - 0.002751 = 0.997249`; `/ (11 × 0.9) = 0.100732`; `Binomial(4; 10, 0.1) = 210 × 10⁻⁴ × 0.9⁶ = 0.011160`; ratio 9.0259 | `2.200` |
| 0 of 7, any `p0` (0.01, 0.5, 0.9) | `-ln 8` | `-2.079` |
| 3 of 3, `p0 = 0.1` | | `5.627` |
| `k = 0 … 10` of 10, `p0 = 0.1` | | `-2.398, -1.705, -0.745, 0.547, 2.200, 4.217, 6.597, 9.354, 12.532, 16.234, 20.733` |

The tail `I(0.1; 5, 7)` is `0.0027510`. Earlier notes gave `0.002746`. The literal sum `1 - Σ_{j=0}^{4} Binomial(j; 11, 0.1)` gives `0.0027510`, and the continued fraction agrees, so the test writes `0.002751`. The Evidence 2.200 does not change at three decimals. The last row is the monotone check written as literals.

Pooled `p0` example: 54 baseline Bins of 196 probes with 27 silent in total give `p0 = 27.5 / 10,585 = 0.0025980`.

#### 3b. Heartbeat Witnesses

**State per device.** `{ last, gaps }`: the time of the last report and a Gap_Ring of the last `gapRingSize` (8, an assumption) gaps between consecutive reports. A report at the same second as `last` adds no gap.

**Rule.**

```
usual  = max(median(gaps), cadenceFloor[source])
known  = |gaps| >= knownRhythmMinGaps            (4)
silent = known and (tEval - last) > silenceMargin × usual    (margin 3)
n = #known devices of the Family and Zone,  k = #silent among them
tEval = t + 300   (end of the Bin; reports with time < tEval are seen)
```

A device with fewer than 4 gaps is in neither `n` nor `k`. `p0` is the pooled `(Σ k + 0.5) / (Σ n + 1)` over the baseline Bins, so a Family whose sensors often go quiet for their own reasons has a high `p0` and needs more silence for the same Evidence (Requirement 13.9). The Evidence is then the formula of 3a.

**Cadence floor.** `cadenceFloor.sensor-community` and `cadenceFloor.wspr` are `measured`. `scripts/measure-cadence.ts` computes, for each source, the median over devices of each device's median gap before the Iberian onset, from the committed fixtures `fixtures/sensor-community/iberia/reports.json.gz` and `fixtures/wspr/iberia/reports.json.gz`, and writes the value with those file names into the settings. `measure-cadence.test.ts` measures again from the named files and fails on any difference or on a missing file (Requirement 37). The design-time measurement (146 s and 120 s, in "Research notes") is information only; the committed value is whatever the script writes.

**Cost and memory.** Per report: one ring push. Per Bin and device: a median of at most 8 numbers. Memory: 10 numbers per device.

**Hand example** (`heartbeat-silence.test.ts`), with a floor of 120 s passed as an argument (a test literal, not the committed value) and margin 3:

| Device | Gaps (s) | Median | Usual | Limit | `tEval - last` | Result |
| --- | --- | --- | --- | --- | --- | --- |
| A | 150, 140, 146, 152, 149 | 149 | 149 | 447 | 460 | silent |
| B | 60, 62, 58, 61 | 60.5 | 120 (floor) | 360 | 300 | alive |
| C | 600, 610, 590 | | | | 9,000 | not counted (3 gaps) |
| D | 118, 121, 120, 119, 122, 120 | 120 | 120 | 360 | 365 | silent |

So `n = 3` (A, B, D) and `k = 2`. With a baseline of 12 Bins of 20 known devices and 30 silent device-bins, `p0 = 30.5 / 241 = 0.12656`, and the Evidence of 2 of 3 is `ln((0.992662 / (4 × 0.873444)) / 0.041968) = 1.912`. Removing device C from the input leaves `n` and `k` unchanged (Requirement 27.17).

#### 3c. Level Witnesses

**Which signals give Evidence.** Only the signals that the registry marks as Evidence_Signals are measured (Decision 42, Requirement 30.9). In the Family `grid` these are the demand series: `Load` of energy-charts and `real` of Red Eléctrica. `forecast` and `scheduled` are plans, and `Nuclear`, `Solar`, `Wind onshore` and `Fossil gas` are generation by fuel. These are shown in the zone result and have no filter, no baseline and no weight. Requirement 42.1 reads the rule for detection and for attribution alike, and this design applies it to both: the Evidence of the Family `grid` in a Bin is the mean of the Evidence of its Evidence_Signals that have a value in that Bin, with equal weights (Requirement 18.12), so a signal with no value (a null, or no sample in the Bin) is left out of the mean and does not count as zero. The Iberian fixture shows why: after 10:15 `Load` is null in energy-charts, so from 10:30 the Family's Evidence is that of `real` alone.

**One value per Bin** (Requirement 42.8). The filter runs on Bins of 300 s, so a series that is not sampled once per Bin is reduced first:

- A demand series sampled faster than a Bin (a one-minute series, say) gives the **mean** of the samples with time in `[t, t + 300)`. Demand is a power averaged over an interval, and the series is baselined on the same statistic, so the mean is consistent from week to week and averaging reduces the noise.
- A series sampled slower than a Bin (`Load` of energy-charts, every 900 s) gives its value only to the Bin that holds its timestamp. The other Bins are missing for that signal. Nothing is held or interpolated, because a held value would enter the Evidence of three Bins as three independent observations.
- A Bin made from several samples is usable only when it holds at least `binMinCoverage` (0.8, assumption) of the samples a full Bin would hold, a full Bin being 300 s divided by the median spacing of the series in that Bin. Otherwise the signal is missing in that Bin.
- Hand example (`bin-value.test.ts`): a one-minute demand series with samples `26,950, 26,980, 27,010, 26,990, 27,020` MW at minutes 0 to 4 gives `26,990` MW. With the sample of minute 1 missing it holds 4 of 5 (0.8) and gives `(26,950 + 27,010 + 26,990 + 27,020) / 4 = 26,992.5` MW. With minutes 1 and 3 missing it holds 3 of 5 (0.6) and the Bin is missing.

**Frequency, one value per Bin.** The frequency series is sampled every second, and a disturbance of the grid shows as an excursion of a few tens of seconds, in either direction. The value of a Bin is the **largest excursion from the level of the previous Bin**:

```
c  = median of the 1 s samples of the previous Bin
x* = the sample of this Bin with the largest |x - c|        (the earliest second on a tie)
d  = x* - c                                                  (Hz, signed)
```

`d` is then the value `v` of the level pipeline: it is compared with the baseline of the same statistic, `y = (d - m) / s`. A Bin with coverage below `binMinCoverage`, or whose previous Bin has coverage below it, is missing. Why this rule:

1. Its noise can be modelled. `d` is an extreme of up to 300 autocorrelated samples and is not normal, but the baseline of 3c uses `d` of the same slot in earlier weeks, so its median `m` and its spread `s` already describe that extreme. A rule whose noise had to be assumed (a single sample, or a mean read as normal) would not have that.
2. It sees a short excursion. The mean of 300 s dilutes a dip of 20 s to a small fraction of itself. The minimum is one-sided, but a grid that loses load or generation moves the frequency either way (Decision 43).
3. It uses no global constant (`science.md`: "never a global constant") and no data from the Bin itself as the reference. The median of the Bin's own samples is the wrong reference when the Bin holds the fall: on the Iberian fixture, Bin 10:30 has median 49.8856 Hz over its 180 samples, and the largest excursion from it is `+0.1238` Hz at 10:32:07, before the fall, while the dip itself (49.844 Hz at 10:33:40, `reference/iberia-witnesses.json`) is `-0.0416` Hz from that median.

The cost of the rule: a frequency that moves to a new level and stays there shows once, in the Bin of the move, because the next Bin takes the new level as `c`. This is acceptable for attribution, which is absorbed at its first crossing, and it is stated here so that nobody reads `d` as a deviation from 50 Hz. Hand example (`frequency-bin.test.ts`): previous Bin median `c = 49.990` Hz, samples of this Bin `49.990, 49.970, 49.820, 49.850, 49.990` (shortened to five, full Bin assumed) give excursions `0, -0.020, -0.170, -0.140, 0`, so `x* = 49.820` and `d = -0.170` Hz. With a baseline `m = 0`, `s = 0.0425` Hz, `y = -4.000`.

**The Iberian fixture has no frequency Evidence.** `fixtures/energy-charts/iberia/frequency.json` holds 241 seconds, from 10:32:00 to 10:36:00. Bin 10:30 has 180 samples (0.60 of a full Bin) and Bin 10:35 has 61 (0.20), both below `binMinCoverage`, and the same-day window `[t - 5 h, t - 30 min)` of `grid-frequency` holds no usable Bin at all. The Family is listed "no baseline" and weighs zero in the test. This is a limit of the fixture and not of the formula: the fixture does not carry the hours of history that a baseline needs, and the design does not invent any (Requirement 11.5).

**Measurement.** `y = (v - m) / s`, the Level_Deviation in units of the Baseline_Spread, with `v` the value of the Bin as above. If `s = 0` the Bin gives no Evidence, the Family is listed as "no spread", and the filter treats the Bin as missing (predict only). This is the Iberian `Nuclear` case: 3,384 MW at every point of the window, MAD 0 (it is a generation series, shown and not weighed, so the case only matters for a series that gives Evidence).

**Filter.** Local level, per signal and per Zone (a frequency series that serves several Zones has one filter state in each of them, Requirement 14.18). One step, given the committed state `(x, P)` of the previous step:

```
predict:  P⁻ = P + q,  S = P⁻ + r,  ν = y - x,  z = ν / √S
gate:     |z| > g  →  x kept, P ← P⁻          (predict only: no correction, variance grows by q)
correct:  K = P⁻ / S,  x ← x + K ν,  P ← (1 - K) P⁻
missing:  predict only, no Evidence, P ← P⁻
```

**Freeze.** The step above is a candidate. The Zone commits it only when no Episode is open at the start of the Bin and none is open at its end. Otherwise the Zone keeps the previous committed `(x, P)`, which is the Frozen_Filter of Requirements 14.14 and 14.19: it neither corrects nor predicts, and `P` does not grow. The Evidence of such a Bin is still defined (Requirement 14.15): `z` is taken against the one-step prediction from the frozen state, `P⁻ = P + q`, `S = P⁻ + r`, and that prediction is not stored. Two consequences: an Episode that opens in a Bin freezes the filter as it was before that Bin, so the opening Bin and every later Bin of the Episode see the same `x`, `P⁻` and `S`; and an Episode that closes in a Bin leaves the filter as it was frozen, and the next Bin steps normally (Requirement 14.19). The freeze is a decision of the Zone (step 10 of "Order of one update"), not of the filter module, which stays a pure function `levelStep`.

**The settings of the filter.**

- `levelProcessNoise q = 0.5` (assumption). `q` is the variance, in squared Baseline_Spread units per Bin, of the random step by which the true level of a signal is assumed to move from one Bin to the next. The assumption is that the level of a signal moves by a step of standard deviation 0.71 spread units per Bin (`√0.5`), that is, half of the baseline variance of one Bin is a real change that carries to the next Bin and half is noise of that Bin.
- `levelMeasurementNoise r = 1 - √q = 0.29289` (derived): the value that makes the innovation variance `S` equal 1 in steady state, so a normal innovation has the scale of one baseline spread.
- `innovationGate g = 4` (assumption): a normal innovation passes the gate except about once in 15,800 Bins, `1 / (2 Q(4))`.
- `levelDropScale D = 10` (assumption): the scale of the drop that the outage hypothesis allows, in spread units: the drop is uniform between 0 and `D`. It shapes the likelihood and does not cap the Evidence. For a drop beyond `D` the term `z² / 2` dominates and the Evidence keeps growing: `z = -12` gives 66.8 and the Iberian `z = -41.1` gives 355.5.

In steady state `P⁻ = √q = 0.70711`, `K = 0.70711`, `P = (1 - K) K = 0.20711`. A new filter starts at `x = 0, P = 0.20711`, so its first gain is already the steady gain.

**Evidence.**

```
E(z) = z² / 2 + ln(√(2π) / D) + ln(Φ(z + D) - Φ(z))
```

with `lnPhiDifference` of "Statistics primitives". Its derivative is `z - E[X | z < X < z + D]` for a standard normal `X`, which is negative because the conditional mean lies above `z`. So `E` falls strictly as `z` rises, and `E(z) < E(0) = -2.077 < 0` for every rise (Requirement 14.13).

| `z` (D = 10) | Evidence |
| --- | --- |
| 0 | `-2.077` |
| -4 | `6.616` |
| +4 | `-3.744` |
| -1.5 | `-0.328` |

**Two-sided Evidence for frequency** (Decision 43, Requirement 42.3). A grid that loses load runs over-frequency and one that loses generation runs under-frequency, so the alternative for the frequency series is "a deviation of unknown size and sign". It is a 50/50 mixture of the one-sided drop alternative and its mirror image, the rise alternative. The likelihood ratio of a mixture is the mean of the two likelihood ratios, and `exp(E(z))` is the ratio for a drop of size uniform on `[0, D]` while `exp(E(-z))` is the same for a rise (the formula applied to the mirrored innovation):

```
E₂(z) = ln( ½ (exp(E(z)) + exp(E(-z))) )
```

Checked with `D = 10`: `E₂(0) = E(0) = -2.077`. `E₂(±4) = ln(½ (e^6.616 + e^-3.744)) = 6.616 - ln 2 + ln(1 + e^-10.360) = 5.923`, as Requirement 42.4 states. `E₂(-12) = 66.140`, which is `66.833 - ln 2`: a deviation far beyond `D` weighs the same as the one-sided Evidence less the cost of not knowing the sign. `E₂` is even in `z`, never lower than `E(0)`, and is computed with the larger of the two terms factored out of the exponentials so that `e^66` does not overflow. The same filter and the same gate serve it: the filter runs on the signed `y`, the gate is on `|z|`, and only the last step, from `z` to Evidence, differs. This Evidence is used by the attribution test only (Requirement 42.5). It is not given to the Block, the CUSUM, P(outage), the Dark_Share or the Level.

**Missing values.** A null predicts and adds nothing, which is the same as removing the Bin while keeping the time axis (Requirement 14.5). The variance still grows by `q`, so the next innovation is not over-confident.

**Hand example of one step** (`level-evidence.test.ts`): `x = 0, P = 0.20711, y = -1.5`. `P⁻ = 0.70711`, `S = 1.00000`, `z = -1.5`, `K = 0.70711`, `x = -1.06066`, `P = 0.20711`, `E = -0.328`.

**Identity** (Requirement 14.7): with `q = r = 0` and `P > 0`, `K = 1` and `x = y`.

**Two traces by hand** (Requirement 14.17). Both start from the steady filter `x = 0`, `P = 0.20711`, and then `y = -12` (a shift of 12 spread units) for every Bin. `q = 0.5` is the variance, in squared spread units per Bin, of the random step by which the true level is assumed to move between two Bins (see "The settings of the filter"), so the predicted variance of a filter that only predicts grows by exactly 0.5 per Bin.

**Trace (a): ten-Bin drop, Episode open from Bin 1 (Frozen_Filter, Requirement 14.11).** The Episode opens in Bin 1, so no Bin is committed and the filter stays at `x = 0`, `P = 0.20711`. Each Bin is judged against the one-step prediction from that frozen state, which is not stored: `P⁻ = 0.20711 + 0.5 = 0.70711`, `S = P⁻ + r = 0.70711 + 0.29289 = 1.00000`.

| Bin | `x` (frozen) | `P` (frozen) | `P⁻` | `S` | `z` | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1 to 10, every Bin | 0 | 0.20711 | 0.70711 | 1.00000 | -12.000 | 66.833 |

The ten Bins are identical because nothing in the filter moves: `x` and `P` are the pre-drop values in every Bin, and `|z| = 12` is beyond the gate in all ten (Requirement 14.11). The Evidence sum is `10 × 66.833 = 668.33`. When the Episode closes, the next Bin starts from `x = 0`, `P = 0.20711` (Requirement 14.19). The filter is therefore never taught that 12 units below the baseline is normal.

**Trace (b): the same shift with no Episode open.** This is a level change in a Family that does not open an Episode: a Family that does not detect (the frequency series, routing), or a Family whose Block does not carry the Zone across its threshold. A shift of 12 spread units in a Detecting_Family of a Zone with no other disagreement would open an Episode in Bin 1, and trace (a) would apply. With no Episode, the gate works as written: a Bin beyond the gate only predicts, so `P ← P⁻` grows by `q` per Bin, and `x` stays at 0.

| Bin | `P⁻` | `S` | `z` | Evidence | `x` after |
| --- | --- | --- | --- | --- | --- |
| 1 | 0.7071 | 1.0 | -12.000 | 66.833 | 0 |
| 2 | 1.2071 | 1.5 | -9.798 | 46.072 | 0 |
| 3 | 1.7071 | 2.0 | -8.485 | 34.549 | 0 |
| 4 | 2.2071 | 2.5 | -7.589 | 27.408 | 0 |
| 5 | 2.7071 | 3.0 | -6.928 | 22.615 | 0 |
| 6 | 3.2071 | 3.5 | -6.414 | 19.188 | 0 |
| 7 | 3.7071 | 4.0 | -6.000 | 16.616 | 0 |
| 8 | 4.2071 | 4.5 | -5.657 | 14.616 | 0 |
| 9 | 4.7071 | 5.0 | -5.367 | 13.016 | 0 |
| 10 | 5.2071 | 5.5 | -5.117 | 11.707 | 0 |
| 11 | 5.7071 | 6.0 | -4.899 | 10.616 | 0 |
| 12 | 6.2071 | 6.5 | -4.707 | 9.693 | 0 |
| 13 | 6.7071 | 7.0 | -4.536 | 8.902 | 0 |
| 14 | 7.2071 | 7.5 | -4.382 | 8.216 | 0 |
| 15 | 7.7071 | 8.0 | -4.243 | 7.616 | 0 |
| 16 | 8.2071 | 8.5 | -4.116 | 7.087 | 0 |
| 17 | 8.7071 | 9.0 | -4.000 | 6.616 | -11.6095 (corrected, `K = 0.96746`, `P = 0.28336`) |
| 18 | 0.7834 | 1.0763 | -0.376 | -1.749 | -11.8937 (`K = 0.72786`) |
| 19 | 0.7132 | 1.0061 | -0.106 | -1.990 | -11.9691 |
| 20 | 0.7076 | 1.0005 | -0.031 | -2.052 | -11.9909 |
| 21 | 0.7072 | 1.0000 | -0.009 | -2.070 | -11.9973 |
| 24 | 0.7071 | 1.0000 | -0.000 | -2.077 | -11.9999 |

The filter predicts only in Bins 1 to 16. At Bin 17 the innovation is `-12 / √9 = -4.000`, which is not beyond the gate (`|z| > g` is strict), so the filter corrects with `K = 8.7071 / 9 = 0.96746`, takes `x = -11.6095` and `P = (1 - K) × 8.7071 = 0.28336`. From Bin 18 the Evidence is negative: the shift has been learnt as the new normal, which is the intended behaviour for a change that is not an outage. The Evidence sum is 331.37 over Bins 1 to 17 and 317.28 over Bins 1 to 24. In a Detecting_Family the CUSUM would have crossed in Bin 1 already.

**`gateRelearnBins` is redundant.** Requirement 14.16 asks for a number of Bins beyond the gate after which the filter corrects again, and Decision 46 lists `gateRelearnBins` among the assumptions, "value from design". The trace shows that the re-lock already follows from the growth of `S` alone. While gated, `S_m = (1 + m) / 2` for the m-th Bin (`S = P⁻ + r`, `P⁻ = 0.20711 + 0.5 m`, `r = 0.29289`). A shift of `Δ` spread units stays beyond the gate while `Δ / √S_m > g`, so the filter corrects again at the first Bin `m ≥ 2 (Δ / g)² - 1`. For `Δ = 12`, `g = 4`: `m = 17`. For `Δ = 6`: `m ≥ 3.5`, so Bin 4. For `Δ = 41.1` (the Iberian demand drop, with no Episode): `m ≥ 210.2`, so Bin 211, 17.6 hours. A fixed `gateRelearnBins` would break this: a shift of 6 units would be learnt after 4 Bins by the natural rule, and the fixed number would either cut it short or hold it for longer than the variance justifies. No Bin counter is kept in `LevelSignalState`, no setting is added, and the settings file has no `gateRelearnBins` (see "Removed settings"). **Requirements 14.16, 14.17 and Decision 46 name `gateRelearnBins`; they should read "learnt again when `S` has grown until the innovation is within the gate", with the formula above.** The behaviour that Requirement 14.16 describes is the same.

**Test note.** At `Δ = 12` the re-lock Bin has `z = -4` exactly in real arithmetic, so floating-point rounding can move the re-lock by one Bin. The unit test pins the trace above, and the property test of the re-lock Bin uses values of `Δ` at least 0.1 away from the boundary.

**Cost and memory.** About 10 operations plus one `lnPhiDifference` per signal and Bin. Memory: `x`, `P` and the same-day window per signal.

### Piece 4: Dark share per Family

**Form chosen: the Jeffreys posterior of one look, fed by a short window of shares.**

```
window: the last M observed shares k_j / n_j since the last cut, M = darkShareWindowBins = 5
s̄ = mean(window)
α = 0.5 + n s̄,   β = 0.5 + n (1 - s̄)          (n = devices expected in the current Bin)
mean = α / (n + 1),   var = α β / ((n + 1)² (n + 2))
cut (Episode opens or closes): window ← []  then the current share is pushed
```

How the constraints hold together:

1. `α + β = n + 1` exactly, so the estimate never claims more than one look at the fleet (Requirement 15.2).
2. The prior `(0.5, 0.5)` is added at every Bin, never scaled, so it is never forgotten. Proportional rescaling is not used.
3. 0 of 3 repeated gives `s̄ = 0` and `Beta(0.5, 3.5)` at every Bin, the first and the hundredth (Requirement 15.4).
4. After `j` Bins of `n` of `n` following a full window of zeros, `s̄ = j / M` and `mean > 1/2 ⇔ n j / M > n / 2 ⇔ j > M / 2`, for every `n`. "Above one half within three Bins" therefore needs `M < 6`. `M = 5` is derived as the largest window meeting that target (`M = 2 × 3 - 1`).
5. The cut clears the window, so the estimate restarts from the prior and the current Bin (Requirement 15.14).
6. Identity, non-strict (Requirement 27.21): the mean is `(1/(n + 1)) × 0.5 + (n/(n + 1)) × s̄`. When the same `k` of `n` repeats, `s̄` moves monotonically to `k / n` and stops there, so the mean moves monotonically to `(0.5 + k) / (n + 1)`, which lies between 0.5 and `k / n`. It never passes `k / n`, and it may stay where it is.
7. `0 < α / (n + 1) < 1` for finite counts, so the mean is never 0 or 1 (Requirements 15.5, 27.10). A missing Bin pushes nothing.

**Cost and memory.** Five numbers per Family and Zone, a mean of five values per Bin.

**Hand traces** (`family-dark-share.test.ts`):

- 0 of 3, Bins 1 to 100: `α = 0.5, β = 3.5`, mean `0.125`, variance `1.75 / (16 × 5) = 0.021875`, standard deviation `0.148`, identical at Bin 1 and Bin 100.
- Step from 0 of `n` to `n` of `n`, window full of zeros before:

| Bin after step | `s̄` | `n = 3`: `α, β`, mean | `n = 100`: `α, β`, mean |
| --- | --- | --- | --- |
| 1 | 0.2 | 1.1, 2.9, 0.2750 | 20.5, 80.5, 0.2030 |
| 2 | 0.4 | 1.7, 2.3, 0.4250 | 40.5, 60.5, 0.4010 |
| 3 | 0.6 | 2.3, 1.7, **0.5750** | 60.5, 40.5, **0.5990** |
| 4 | 0.8 | 2.9, 1.1, 0.7250 | 80.5, 20.5, 0.7970 |
| 5 | 1.0 | 3.5, 0.5, 0.8750 | 100.5, 0.5, 0.9950 |

**Dark_Share_Interval** (shared with piece 9, `dark-share/interval.ts`):

1. Beta_Match: if `0 < m < 1` and `0 < v < m (1 - m)`, then `ν = m (1 - m) / v - 1`, `a = m ν`, `b = (1 - m) ν`. Otherwise "no fit": the interval is `[0, 1]` and `fullRangeNoBetaFit = true` (Requirements 15.9, 20.10).
2. Quantiles `intervalLowerQuantile = 0.05` and `intervalUpperQuantile = 0.95` by bisection on `I(x; a, b)` over `[0, 1]`, stopping at a width of `1e-12` (about 40 steps, each one incomplete-beta evaluation).
3. Widening: `lower = min(q05, m)`, `upper = max(q95, m)`, and `intervalWidened = true` if either end moved (Requirement 15.8).

Hand checks (`interval.test.ts`):

- `m = 0.125, v = 0.021875`: `ν = 0.109375 / 0.021875 - 1 = 4`, so `a = 0.5, b = 3.5`, the same Beta. 5th percentile `0.000603`, 95th percentile `0.4441`. These were checked by numerical integration of the density (CDF 0.0500 and 0.9500). Not widened.
- `Beta(0.01, 1)`: the CDF is `x^0.01`, so the 95th percentile is `0.95^100 = 0.0059205` and the 5th is `0.05^100 ≈ 7.9e-131`. The mean is `0.01 / 1.01 = 0.0099010`, above the 95th percentile, so the upper end moves to 0.0099010 and `intervalWidened = true` (Requirement 15.11).

### Piece 5: Late data

**State per Zone.** The observations of the last `L = lateWindowBins` Bins (12, an assumption: an observation more than one hour late is rare enough to be refused as "too late"), keyed by `(family, bin, signal or device id)`, and a snapshot of the whole zone state at the start of that window.

The snapshot is per Zone, not per Family, because pieces 6 to 9 combine Families: a late value of one Family can change the zone Evidence, the Episode and the cut of every other Family's dark share. Requirement 16.1 says "per Family"; see "Inconsistencies found".

**Update.**

```
on observation o for bin b:
  b < windowStart          → state unchanged, return "too late"
  otherwise                → store[o.key] ← o        (replace, so a duplicate changes nothing)
                             state ← snapshot; replay updateZone for every bin from windowStart to now
on advancing to a new bin:
  when now - windowStart >= L bins → snapshot ← updateZone(snapshot, bin windowStart); drop its observations
provisional(bin) = bin >= windowStart
```

Everything the recursions decide is decided again during the replay: the baseline freeze, the opening and closing of an Episode and therefore the memory cut of piece 4, the gate and the freeze of the level filters (piece 3c), the CUSUM, the forward step and the attribution (its first crossing and the held statistic). The CUSUM runs on data time because the replay walks Bins in data order whatever the arrival order. Results of Bins inside the window are Provisional. A Bin becomes final when it leaves the window, and its published real-time figure is not rewritten after that.

**Cost and memory.** On time: one zone update. Late: at most `L` zone updates. Memory: `L` Bins of observations and one state copy per Zone.

**Hand trace** (`late-window.test.ts`). One Device_Family, `n = 3`, `p0 = 0.1`, `L = 3`, no Episode. Observations: Bin 1: 0 of 3, Bins 2, 3, 4: 3 of 3. Evidence: `-ln 4 = -1.386` for 0 of 3 and `5.627` for 3 of 3.

On time:

| Bin | Evidence | CUSUM | window | mean |
| --- | --- | --- | --- | --- |
| 1 | -1.386 | 0 | [0] | 0.1250 |
| 2 | 5.627 | 5.627 | [0, 1] | 0.5000 |
| 3 | 5.627 | 11.253 | [0, 1, 1] | 0.6250 |
| 4 | 5.627 | 16.880 | [0, 1, 1, 1] | 0.6875 |

Bin 2 late, delivered after Bin 3 was scored:

| Step | Evidence | CUSUM | window | mean |
| --- | --- | --- | --- | --- |
| Bin 1 | -1.386 | 0 | [0] | 0.1250 |
| Bin 2 (missing) | 0 | 0 | [0] | 0.1250 |
| Bin 3 | 5.627 | 5.627 | [0, 1] | 0.5000 (provisional) |
| Bin 2 arrives: restore snapshot (before Bin 1), replay 1, 2, 3 | | 0, 5.627, 11.253 | [0, 1, 1] | 0.6250 |
| Bin 4 | 5.627 | 16.880 | [0, 1, 1, 1] | 0.6875 |

The final state equals the on-time state (Requirement 16.4). Delivering Bin 2 a second time replaces the stored observation with itself and replays to the same state (Requirement 16.7). An observation for a Bin before the window start returns "too late" and leaves the state unchanged.

### Inconsistencies found

These points of `requirements.md` sit badly with pieces 1 to 5 as designed. None has been changed in the requirements.

1. **Probe same-day window and Requirement 11.11.** The glossary defines the probe Same_Day_Baseline as "the 20-minute counts of the whole Event_Window", which includes three hours after the onset. Requirement 11.11 says every Baseline uses data earlier than the Bin. This design uses `[t - 5 h, t)` in 5-minute Bins for the detector. The 20-minute counts stay in the Reference_Statistics only.
2. **"Hour of week" and the top-of-hour dip.** `science.md` and Requirement 11.1 say hour of week, and Requirement 11.12 needs the top-of-hour dip of the radio receivers compared with the same dip. Settled by Decisions 38 and 43: the slot is one hour for every Family, and only `radio` declares a 5-minute slot. Piece 1 states the numbers stored (59,136 per Zone with all nine Families, 26,880 without `radio`).
3. **Requirement 16.1 says "per Family".** The window of observations can be per Family. The snapshot and the replay have to be per Zone, because Episode, cut and attribution depend on all Families.
4. **Gate and "never learnt as normal".** Settled by Decision 35. While an Episode is open the filter is frozen, so an outage is never learnt. With no Episode open the gate only predicts, and a long shift is learnt again once `S` has grown enough (trace (b) of piece 3c: `Δ = 12` re-locks at Bin 17). Requirement 14.16 and Decision 46 add a setting `gateRelearnBins`. This design reports it redundant, because the re-lock Bin `m ≥ 2 (Δ / g)² - 1` follows from `q`, `g` and `Δ`, and a fixed number would contradict it. The requirement wording needs that one change.
5. **Requirement 13.9 against the pooled `p0`.** `science.md` says the normal silence rate of citizen sensors is "measured per device". Requirement 13.15 and Decision 22 pool `p0` over the Family. This design pools. A per-device rate with a Poisson-binomial likelihood is the alternative, and it was not chosen because its exact form costs `O(n²)` per Bin.
6. **Requirement 15.1 "Beta-Binomial update".** The chosen form is the Jeffreys posterior of one look, fed by a window of five shares. It is not a sequential Beta-Binomial update, because such an update cannot meet 15.2 and 15.4 together without rescaling, which Decision 24 forbids. The wording of 15.1 accepts this form under that name (Decision 39(b)).
7. **Requirement 14.3 and the level gate.** The Evidence of a gated Bin is still computed from its `z`, as the formula says. With `D = 10`, a drop larger than `D` still gives large positive Evidence (66.8 at `z = -12`) because the `z² / 2` term dominates. The setting is named `levelDropScale` (Drop_Scale) for that reason: it shapes the likelihood and does not cap the Evidence (Decision 36).


## The nine pieces, part 2

This section covers pieces 6 to 9 of `science.md`, plus levels, magnitude and the hindsight re-run. It continues the notation of part 1: `t` the Bin start, Evidence `E` the log-likelihood ratio of piece 3, `thr` the Onset_Threshold. Numbers were recomputed with throwaway Node scripts outside the engine, run from the git-ignored `.cache/` folder and deleted afterwards, against `reference/events.json`, `reference/expected.json`, `fixtures/ree/iberia/demand.json` and `fixtures/energy-charts/iberia/frequency.json`.

### Piece 6: Onset

**State per Family, Zone.** One number, the CUSUM `cusum`, and the Bin at which it last stood at zero, `lastZeroBin`.

**Update**, once per Bin, for every Detecting_Family:

```
cusum ← min(cap, max(0, cusum + E))        no drift term
if cusum == 0: lastZeroBin ← this Bin
cap = 2 × onsetThreshold
```

A Family with zero or missing Evidence (stale, unreachable, no baseline, baseline too short, no spread) adds nothing, so its CUSUM only falls, never rises, on such a Bin (Requirement 17.6).

**Block_Statistic.** Inside a Block, the weighted mean of the CUSUM values of its Detecting_Families, with the weights of Requirement 18.5: while at least one Family of the Block has devices expected, the whole weight goes to the Families that have devices expected, shared in proportion to their devices expected, and the Families with none get zero; while no Family of the Block has devices expected, each Family gets `1 / (number of Families of the Block)`. `blockWeights` (shared with piece 7, `p-outage/hidden-markov.ts`) computes this once per Bin and is reused by both pieces, so the two recursions can never disagree on a weight.

**Onset_Statistic.** The sum of the Block_Statistic over all Blocks.

**Onset_Threshold.** `ln(bins per day × zones ÷ false alarms allowed per day)`, with `false alarms allowed per day = falseAlarmTarget × 24 × zones` for the stated target of 1 false alarm per 10,000 Control_Zone hours. The zone count cancels:

```
thr = ln( 288 × zones / (zones × 24 / 10,000) )
    = ln( 288 × 10,000 / 24 )
    = ln(120,000)
    = 11.695
```

to three decimals, for any `zones` from 1 to the 17 reference zones to a much larger operational count. This is why the design states one threshold rather than one per zone count: the false-alarm budget is stated per zone-hour, so it scales with the zone count exactly as the window count does, and the ratio is constant. `onsetThreshold` in the Detector_Settings therefore holds the single derived value `11.695247021764184` with the formula above and the target `1 / 10,000` as its provenance, not a per-deployment recomputation.

**Calibration factor.** Requirement 17.4 raises the threshold by a factor derived from the Control_Zones, because the Families inside a Block are not independent in the way the false-alarm formula assumes (their measurement errors are correlated, which is the definition of a Block). The factor is computed once, deterministically, by the Validator before measuring detection, never tuned per Event:

```
thr_empirical = the smallest level h such that the Onset_Statistic crosses h upward at most
                falseAlarmTarget × (zone-hours of the Calibration_Windows) times in those windows
calibrationFactor = max(1, thr_empirical / thr)          raisedThreshold = thr × calibrationFactor
```

**Windows.** Calibration uses the Earlier_Week_Control windows of weeks 2 and 3 only (Decision 45, Requirement 47): 8,336 + 8,320 = 16,656 zone-hours, 199,872 Bins (`reference/earlier-weeks.json`). False alarms and detection are reported on the Event windows and the Earlier_Week_Control windows of week 1 (8,328 zone-hours), never on the calibration windows. The factor is a multiplier on the threshold, as before. Counting upward crossings and not Bins above the level matters: a CUSUM that has crossed stays above the level for several Bins, and Bins above would count one alarm many times. At the target of 1 per 10,000 zone-hours the calibration windows are expected to hold `16,656 × 10⁻⁴ = 1.67` false alarms, so `thr_empirical` is read off at most one crossing. It is therefore a coarse estimate, and the Scoreboard prints the number of crossings that fixed it. The factor is never below 1: it raises the threshold and never lowers the derived one.

**Baselines in the calibration windows.** A calibration window of week 2 has one earlier week in the committed fixtures (week 3), and a window of week 3 has none, so both use the Same_Day_Baseline (fewer than two earlier weeks, Requirement 11.4). Event windows have three earlier weeks and the windows of week 1 have two (weeks 2 and 3), so they use the Hour_Of_Week_Baseline (`widen(3) = 1.1285`, `widen(2) = 1.2216`). The factor is therefore measured on a mix of baselines that the measurement windows do not have. This is stated on the Scoreboard through the split by Baseline_Kind (Requirement 11.13), and it is listed as open in "Could not decide".

Both the factor and the windows it came from are written into the Detector_Settings (Requirement 17.4), with Setting_Kind `measured` and `measuredFrom` naming the earlier-week fixtures of weeks 2 and 3. The Validator computes it exactly once, from committed data, and applies the same raised threshold to every Event and every Control_Zone (Requirements 25.7, 25.8); it is not an event-by-event fit.

**Onset Bin.** The earliest Bin at which a contributing Family's CUSUM last stood at zero before the Onset_Statistic crossed the threshold: the `min` over the contributing Families (weight above zero, CUSUM above zero) of their `lastZeroBin`, as `science.md` piece 6 and Requirement 17.5 say. The onset is the first moment at which any Family that fed the crossing began to rise.

**Hand example** (`cusum.test.ts`). One Family, no Block-mates, `thr = 11.695`, `cap = 23.390`. Evidence sequence `-1.386, -1.386, 5.627, 5.627, 5.627, 5.627`:

| Bin | `E` | `cusum` before | `cusum` after | `lastZeroBin` |
| --- | --- | --- | --- | --- |
| 1 | -1.386 | 0 | 0 | 1 |
| 2 | -1.386 | 0 | 0 | 2 |
| 3 | 5.627 | 0 | 5.627 | 2 |
| 4 | 5.627 | 5.627 | 11.254 | 2 |
| 5 | 5.627 | 11.254 | 16.881 | 2 |
| 6 | 5.627 | 16.881 | 22.508 | 2 |

The Onset_Statistic crosses `11.695` at Bin 4 (`11.254 → ` wait, crosses at the Bin where the running sum first reaches or exceeds `thr`: Bin 4 has `cusum = 11.254 < 11.695`, Bin 5 has `16.881 >= 11.695`. The crossing Bin is 5, and the onset is `lastZeroBin = 2`, the last Bin before the rise where the CUSUM was zero.

**One-Family identity** (Requirement 27.19). With one Detecting_Family and no Block-mates, `blockWeights` gives that Family weight 1, so `Block_Statistic = cusum` of that Family, and with one Block, `Onset_Statistic = Block_Statistic`. The identity holds at every Bin, not only at the crossing Bin, because both sums collapse by construction, not by cancellation.

**Constant-evidence identity** (Requirement 27.20). For a constant `e > 0` starting from `cusum = 0`: `cusum_n = min(cap, n e)`, so it grows by exactly `e` per Bin until `n e >= cap`, after which it stays at `cap`. For `e = 5.627` and `cap = 23.390`, `cusum` is `5.627, 11.254, 16.881, 22.508, 23.390 (capped), 23.390, …` — the fifth Bin would give `28.135` uncapped, so it clips to `23.390` from Bin 5 on.

**Cost and memory.** One `min`/`max` per Family and Bin; one weighted mean per Block; one sum per Zone. Two numbers of state per Family and Zone.

### Piece 7: P(outage)

**States.** `normal`, `outage`. No third state; "recovering" is a label on top (Requirement 18.11), not a Markov state.

**Transition probabilities**, derived from `outagesPerZoneYear = 1` and `expectedOutageHours = 6` (Requirement 18.10):

```
binsPerYear = 365.25 × 24 × 12 = 105,192
pIn  = outagesPerZoneYear / binsPerYear = 1 / 105,192 = 9.50643 × 10⁻⁶
pOut = 1 / (expectedOutageHours × 12) = 1 / 72 = 0.0138889
resting P(outage) = pIn / (pIn + pOut) = pOut / (pIn + pOut) ... 
```

computed directly: `pIn + pOut = 1/71.9508`, and `resting = pOut / (pIn + pOut) = 0.00068399`, which is `72 / 105,264` exactly (`105,264 = 105,192 + 72`), confirming the figure in `science.md` and Requirement 18.10 to five significant figures: `0.00068399 ≈ 0.0007`.

**Zone Evidence `E`.** Distinct from the Onset_Statistic of piece 6 even though both start from the same per-Family Evidence: the Onset_Statistic is a CUSUM (a running sum, capped, that only resets to a lower value when Evidence turns negative and the floor at 0 is hit), while the zone Evidence `E` of this piece is the **Evidence of the current Bin alone**, combined across Blocks and, inside a Block, as the same weighted mean (`blockWeights`, shared with piece 6). `E` has no memory; the memory of "how long has this been going on" lives entirely in the forward-step probability `P(outage)` of this piece and in the CUSUM of piece 6, not in `E` itself.

```
E = Σ_blocks blockStatistic_of_this_Bin_only(block)   (not the CUSUM)
```

**Forward step.**

```
predicted P(outage before) = p·(1-pOut) + (1-p)·pIn
likelihoodRatio = exp(E)
posterior odds = predicted odds × likelihoodRatio
p ← posterior odds / (1 + posterior odds)
```

so that `oddsAfter / oddsPredicted = exp(E)` exactly (Requirement 27.26), by construction: `odds = p/(1-p)`, and Bayes' rule on a two-state Bernoulli gives exactly this multiplicative update when `E` is the log-likelihood ratio of the two states.

**Hand example** (`hidden-markov.test.ts`). Start at the resting probability `p₀ = 0.00068399`. One Block, one Family, Evidence sequence `0, 0, 5.627, 5.627`:

| Bin | `p` before | predicted `p` | `E` | `exp(E)` | `p` after |
| --- | --- | --- | --- | --- | --- |
| 1 | 0.00068399 | 0.00068399 (within rounding; `pIn` moves it by `9.5e-6 × (1-p)` and `pOut` by `0.01389 × p`, which exactly cancel at the resting point) | 0 | 1 | 0.00068399 |
| 2 | 0.00068399 | 0.00068399 | 0 | 1 | 0.00068399 |
| 3 | 0.00068399 | 0.00068399 | 5.627 | 278.07 | 0.16021 |
| 4 | 0.16021 | 0.15935 (predicted drifts slightly toward resting as `pOut` pulls down and `pIn` pulls up) | 5.627 | 278.07 | 0.98129 |

Working for Bin 3: predicted odds `= 0.00068399 / 0.99931601 = 0.00068446`; posterior odds `= 0.00068446 × 278.07 = 0.19031`; `p = 0.19031/1.19031 = 0.15995`. (Recomputed precisely: `0.15995`, not `0.16021`; the table above states the precise value.) Working for Bin 4: predicted `p = 0.15995 × (1 - 1/72) + (1-0.15995) × 9.50643e-6 = 0.15772 + 0.0000080 = 0.15773`; predicted odds `= 0.18724`; posterior odds `= 0.18724 × 278.07 = 52.075`; `p = 52.075/53.075 = 0.98116`.

**Recovering label.** Once an Episode is open and the Fused_Dark_Share has fallen below half of its peak since the Episode opened, the Zone_Result carries `episode.recovering = true`, computed from the peak tracked in `EngineState.byZone[*].episode.peakFusedDarkShare` (Requirement 18.11). It is read off the state; it changes nothing in the forward step.

**Episode lifecycle** (confirmed by the user, Decisions 32 and 40; Requirement 36):

1. **Opens** at the first Bin where the Level of the Zone reaches `watch` and no Episode is already open (Requirement 36.1). A Zone can therefore be at `watch` with an Episode open but never reach `confirmed`; this is the normal case of a false alarm or a single-witness disruption.
2. **Closes** in one of two ways that cannot both apply to one Episode (Requirement 36.8). (i) An Episode that has reached `P(outage) >= 1/2` closes at the first Bin where `P(outage)` falls below one half (Requirement 36.2). (ii) An Episode whose `P(outage)` has stayed below one half in every Bin since it opened closes at the last of `episodeQuietBins` consecutive Bins in which the Onset_Statistic stayed below the Onset_Threshold (Requirement 36.7). `episodeQuietBins = 3` is an assumption: 15 minutes below the threshold is taken to mean that a borderline `watch` has ended, and a single noisy Bin does not close it and does not reopen it. Rule (ii) needs the Onset_Statistic below the threshold and not at zero, which is the same unit as the opening rule. A Bin in which the statistic is back above the threshold restarts the count. An Episode that has reached one half and is still open is not closed by (ii), whatever the statistic does.
3. **Re-opening is blocked** until the Onset_Statistic has been below the Onset_Threshold in at least one Bin since the close (Requirement 36.4), so a Zone cannot re-open on the same sustained signal that just closed.
4. The Baseline freeze (piece 1), the Fleet_Drift freeze (piece 2), the level filter freeze (piece 3c), the Family_Dark_Share memory cut (piece 4) and the Attribution start (piece 8) all key off the same opening and closing Bins (Requirement 36.5). The cost of a 3-Bin wait in rule (ii) is that a borderline Episode keeps the baselines and filters frozen for 15 minutes longer.

**Watch with no Episode open.** Requirement 36.1 only opens an Episode when the Level *reaches* `watch` (an upward crossing). A Zone already at `watch` with an Episode open stays open while the Onset_Statistic stays above threshold, even if it later drops and crosses upward again without reaching zero; no second Episode opens on top of an open one. A Level of `watch` is therefore reported only while an Episode is open, by construction: nothing sets `watch` without that crossing having opened one in the same Bin.

**Cost and memory.** One multiply, one division, one `exp`, per Zone and Bin (the Blocks' weighted mean is shared with piece 6). State: `p`, the episode record of Requirement 36 (open flag, opened-at Bin, reached-half flag, peak Fused_Dark_Share, below-threshold-since-close flag).

### Piece 8: Attribution

**Observations that feed the test (Attribution_Families only, Requirement 19.2):** the demand series of `grid` (`Load` of energy-charts and `real` of Red Eléctrica), grid frequency, routing, and any future battery-report family declared with `feedsAttribution = true` (none exists yet, Decision 16). Generation by fuel is shown and not weighed (Decision 42). `science.md` states this rule under attribution only ("of a grid family only the demand series give evidence"); Requirement 42.1 applies it to detection as well, and so does this design (piece 3c). The `science.md` sentence should say so.

**Weights.**

- **Grid demand.** The Attribution_Weight of a Bin is the Family's own level Evidence of piece 3c, drop against normal, because under "internet only" the grid is normal. It is the mean of the Evidence of the Evidence_Signals that have a value in the Bin, with equal weights (Requirement 18.12, Requirement 42.2), so a Zone with `Load` and `real` weighs them half each and a Zone with one weighs it fully. It is added in every Bin where the Observation is present, because a persistent drop is measured again in each Bin (Decision 37). A Bin with a missing value or no Baseline_Spread adds zero (Requirement 19.20).
- **Grid frequency.** The weight is the two-sided Evidence `E₂` of piece 3c (Requirement 42.3). The registry lists for each frequency series the Zones that it serves. One series serves every Zone of its synchronous area, and each Zone has its own filter state, so an Episode in one Zone freezes the filter of that Zone only (Requirement 14.18). A Zone that no series serves gets no frequency Evidence and does not borrow another area's series (Requirement 30.12).
- **Routes.** One `Routes_Observation` per Zone and Episode, formed from the latest available ratio when routing data exists, added once at that Bin and never again in the same Episode (Requirement 19.6). Its weight is `ln(P(intact | power) / P(intact | internet))` or the "not intact" counterpart, with both numerator and denominator Jeffreys counts read by code from `reference/` (Requirement 19.11), and `1/2` for the internet-only side because the reference set holds no internet-only Event (Decision 13, 27).
- **Browser battery.** A change from `charging` to `battery` counts as weight for `electrical`; `charging` or no report weighs zero (Requirement 19.10). No registry entry exists yet, so this branch is implemented and tested but unreachable in the current fixtures.

**Test mechanics.** A sequential probability ratio test (SPRT) between "power" (`H1`) and "internet only" (`H0`). The statistic starts at 0 when the Episode opens (Requirement 19.21) and accumulates the sum of weights above. While the statistic sits strictly between the two thresholds, the Attribution is `undetermined` (Requirement 19.4). The thresholds come from a target false-positive rate `α` and false-negative rate `β` on the two hypotheses by Wald's rule, `upper = ln((1-β)/α)` and `lower = ln(β/(1-α))`. With `α = β = 0.01` (an assumption: the reference set has no internet-only Event to measure `β` against, so this is a stated target and not a measured error rate), `upper = ln(99) = 4.595` and `lower = -ln(99) = -4.595`. These are derived from `α` and `β`. They are not the `±ln(19) = ±2.944` that `α = β = 0.05` would give: the Block_Error_Rate of 0.05 belongs to a different test and is a separate setting (Requirement 25.3).

**Absorbing at first crossing (Decision 41, Requirement 19.22).** When the statistic first reaches `upper` or `lower`, the statistic itself is set to that threshold, `decided` is set to the kind (`electrical` at `upper`, `internet_disruption` at `lower`) and `decidedAt` to the Bin. From then on the statistic is held at the threshold and every later weight is ignored until the Episode closes. The two figures behind the answer (Requirement 19.8) are then the held statistic, which equals the threshold crossed, and the thresholds. This keeps a kind from flipping inside an Episode because the grid filter goes on emitting Evidence Bin after Bin, and it keeps a value such as 355 from standing next to a threshold of 4.6. The statistic starts at zero when an Episode opens (Requirement 19.21), and a new Episode starts a new test.

**Can the answer change during an Episode?** Only through the Late_Window replay of Requirement 16. A late observation restores the snapshot, replays the Bins from the start of the window, and recomputes the whole test: which Bin first crossed, whether a threshold was crossed at all, and so the kind. This holds for the Bins still inside the Late_Window (at most `L = 12` Bins back). Once a Bin leaves the Late_Window its published kind is final. Outside a late replay the kind of an Episode never changes after its first crossing.

**The Iberian fixture, computed.** `fixtures/ree/iberia/demand.json` (Red Eléctrica `real`, 5-minute bins, 61 rows from `2025-04-28T08:00Z`) and `fixtures/energy-charts/iberia/frequency.json` (1-second ENTSO-E frequency, only `2025-04-28T10:32:00Z` to `10:36:00Z`), against `assumedOnsetUtc = 2025-04-28T10:33:00Z = 1745836380` (`reference/events.json`, event `iberia`).

Same-day baseline for demand, window `[onset - 5h, onset - 30min) = [05:33, 10:03)`, 25 non-null rows (08:00–10:00): median `27,576` MW, MAD `423` MW, spread `s = 1.4826 × 423 = 627.14` MW — the same figures as part 1's design-time check, reconfirmed here with the Episode-aware same-day window. First Bin fully after onset starts at `10:35:00Z` (the onset falls 180 s into the `10:30` Bin): value `1,785` MW, deviation `z = (1785 - 27576) / 627.14 = -41.12`.

Running the piece-3c filter with the committed settings (`q = 0.5`, `r = 0.29289`, steady-state `P = 0.20711`, gate `g = 4`, `D = 10`) and the log-space `lnPhiDifference` of "Statistics primitives" (checked first against the literals `E(0) = -2.077`, `E(-4) = 6.616`, `E(4) = -3.744`). Only the demand series gives Evidence: in energy-charts `Load` has a value every 15 minutes and is null after 10:15, so the Evidence of the Family at 10:35 is that of `real` alone.

| Bin (UTC) | demand MW | `y` | `z` | grid Evidence `E` |
| --- | --- | --- | --- | --- |
| 10:35, filter at rest (`x = 0`, `S = 1`) | 1,785 | -41.125 | -41.125 | **355.51** |
| 10:35, filter run over the fixture rows 08:00 to 10:30 | 1,785 | -41.125 | -40.181 | 346.10 |

The first row is the figure of the hand calculation. The second runs the filter over the 08:00 to 10:30 rows with the fixed baseline (`x = -0.943` before 10:35, because the 10:30 row, 26,968 MW, is already 0.97 spread units low). Either way the first Bin after the onset has an Evidence about thirty times the Onset_Threshold `11.695` and more than the CUSUM cap `2 × 11.695 = 23.390`, so the CUSUM of the demand Family saturates at the cap in that Bin. The statistic of the attribution test is not capped, so it passes the upper threshold `4.595` in the same Bin, is set to `4.595` and absorbed. **The attribution test first crosses at `10:35:00Z`, the first Bin of the Event_Window after the onset, and the only Family that fed it is grid demand (`real`).** Nothing else feeds it: frequency has no baseline (below), a Routes_Observation adds at most `+0.595` (below), and the Internet_Dependent Families weigh zero. The Episode opens in the same Bin (the Onset_Statistic crosses), so from the next Bin the filter is frozen at `x = -0.943`, `P = 0.20711` and every later Bin of the Episode sees the same prediction. The next three rows of the fixture (10:40 to 10:50: 1,778, 1,771 and 1,771 MW) each give `z ≈ -40.2` against the frozen state and an Evidence of about 346, none of which changes the answer.

This is a numeric instance of part 1's "Inconsistencies found" item 7: `D = 10` shapes the likelihood and does not cap the Evidence, so a 41-spread-unit drop gives Evidence of about 350 (Decision 36).

Frequency gives no Evidence for this fixture. `frequency.json` holds 241 seconds, from `10:32:00` to `10:36:00`, so only 60 seconds precede the onset. Bin 10:30 has 180 samples (0.60 of a full Bin) and Bin 10:35 has 61 (0.20), both below `binMinCoverage` (0.8), and the Bin before 10:30 has no samples, so the reference level `c` of the Bin rule does not exist for 10:30. The same-day window `[onset - 5h, onset - 30min)` holds no usable Bin either. The Family is listed `"no baseline"` and weighs zero in the test, although `minHz = 49.844` at `10:33:40Z` (`reference/iberia-witnesses.json`) is itself a large deviation. This is a limit of the fixture. The design does not invent history (Requirement 11.5).

**One weight per Bin for a grid Family with several signals.** Settled by Decision 42. Only `Load` and `real` give Evidence. They are measured as separate level signals, each with its own filter, and the Evidence of the Family in a Bin is the mean of those with a value in the Bin, with equal weights. This is the rule of Requirement 18.12 reused for signals, and it counts the one underlying demand drop once and not once per series. Generation by fuel, `forecast` and `scheduled` have no filter and no weight. The Iberian reference figures for generation (`minOverNormal` `0.278` for `Solar`, `0.748` for `Wind onshore`, `0.181` for `Fossil gas`) are shown in the zone result as they are.

**Frequency, both directions.** Settled by Decision 43. An islanded grid with more generation than load runs over-frequency, so a one-sided drop formula would score it as evidence against `electrical`. The two-sided `E₂` of piece 3c is used for attribution, and frequency is never used for detection. The registry's list of served Zones is the only place that maps a series to Zones.

**Dependence: why the grid weight adds in every Bin.** A persistent drop in a demand series gives positive Evidence in every Bin, and the test sums it Bin by Bin (Decision 37). Routes and the browser battery change are single facts per Episode and are added once. A demand series is a measurement repeated in time of a quantity that stays low while the outage lasts, so each Bin is a new reading and the Evidence adds. The statistic is therefore not a calibrated log-likelihood ratio, because consecutive readings of one level are correlated. The practical effect is bounded by absorption: a real outage crosses within the first Bin or two (the Iberian demand crosses in Bin 1 with an Evidence of about 350 against a threshold of 4.595), after which the statistic is held at the threshold and further Evidence changes nothing. `docs/METHOD.md` states that the statistic is a decision score and not a calibrated ratio.

**Routes.** From the 17 reference zones (`reference/expected.json`, field `routingMinOverNormal.v4Prefixes`), Cuba and Sri Lanka are `null` (no RIPEstat archive), leaving 15 non-null ratios: `0.895, 0.914, 0.965, 0.986, 0.980, 0.917, 0.968, 0.997, 0.903, 0.995, 0.997, 0.964, 0.930, 0.938, 0.965`. At the committed `routesIntactThreshold = 0.90` (Decision 27, chosen after seeing these fifteen ratios — recorded, not re-derived, and `docs/METHOD.md` states this, Requirement 29.9), 14 of 15 are "intact" (`>= 0.90`) and 1 ("Spain", `0.895`) is "not intact." With Jeffreys pseudo-counts `0.5` added to both: `P(intact | power) = (14 + 0.5) / 15 + 1 = 14.5 / 16 = 0.90625`. The internet-only side has no reference case, so it is `1/2` on both outcomes (Decision 13). The weights:

```
w(intact)     = ln(0.90625 / 0.5) = ln(1.8125) = 0.5947
w(not_intact) = ln(0.09375 / 0.5) = ln(0.1875) = -1.6740
```

confirming `+0.595` and `-1.674` from the Decisions section exactly (to three decimals, recomputed independently here). Both are far inside `±ln(99) = ±4.595`, so **routes alone, as a single observation, cannot cross either threshold of the SPRT** — the largest possible single-observation weight magnitude is `1.674`, well under `4.595`. This confirms Requirement 19.17/19.18's expectation numerically: an Episode seen only by Routes stays `undetermined` by construction, since Routes contributes once per Episode and that one contribution cannot reach either bound alone.

**Cost and memory.** One `ln`, one comparison, per Family that feeds Attribution per Bin; one Jeffreys-ratio lookup for Routes, computed once per Episode. State: the SPRT statistic, the decided kind and Bin, and whether Routes has already been added for this Episode (Requirement 19.6).

### Piece 9: Fused dark share

**Form.** Memoryless combination of the Family_Dark_Share figures (piece 4) of one Bin only; no memory of its own (Requirement 20.1), the memory lives in piece 4 and is cut at the same moments (Requirement 15.14).

**Across independent Blocks:** information adds. For Blocks with combined estimates `(mean_b, var_b)`, the fused information is `Σ_b 1/var_b`, and the fused mean is the information-weighted mean of the `mean_b`.

**Inside a Block:** the Family_Dark_Share estimates are averaged with weights proportional to `1/variance`, summing to one (Requirement 20.4). The variance of that average is where the design has to choose between two forms:

1. **Standard inverse-variance pooling**, `varPooled = 1 / Σ(1/var_i)`. This is the maximum-likelihood combination of independent unbiased estimators of the same quantity, but Family_Dark_Share estimates inside a Block are explicitly *not* independent (that is what a Block means), so treating them as independent measurements of one true dark share understates the combined uncertainty. Numeric check, reusing two Family_Dark_Share estimates from part 1 (`A = Beta(0.5, 3.5)`, mean `0.125`, variance `0.021875`; `B`, the `n = 100` step-table row 3 of part 1, `Beta(60.5, 40.5)`, mean `0.599010`, variance `0.0023549`): `varPooled = 1 / (1/0.021875 + 1/0.0023549) = 0.0021260`, which is **below** `B`'s own variance of `0.0023549` — violating Requirement 20.4's "never below the smallest variance of its Families" by about 10 %.
2. **`(Σ wᵢ σᵢ)²`**, the squared weighted mean of the *standard deviations* (the requirements author's suggestion). With the same weights `w_A = 0.0972`, `w_B = 0.9028` (from the inverse-variance weights above): `σ_A = 0.14790`, `σ_B = 0.04853`, `Σ wᵢσᵢ = 0.0972 × 0.14790 + 0.9028 × 0.04853 = 0.05816`, `varMix = 0.05816² = 0.003383`, which is **above** `minFamilyVar = 0.0023549` by about 44 %, satisfying the requirement with room to spare, and it degrades gracefully to the single-Family case (`varMix = var_i` when one weight is 1).

**Decision: form 2, `(Σ wᵢσᵢ)²`, is adopted.** It is the one of the two that satisfies Requirement 20.4 on this worked example (and in general: it is a weighted average of standard deviations, squared, which by Jensen's inequality on the convex map `σ ↦ σ²` with the same weights is always at least the weighted average of the variances, and a weighted average of the Family variances is always at least the minimum Family variance). Standard inverse-variance pooling is the better-known form but is inappropriate here precisely because it assumes independence inside a Block, which Blocks are defined to not have (`science.md`'s "A piece that repeats the job of another is not added": pooling-as-if-independent would quietly re-introduce the "counted twice" problem that Blocks exist to prevent, this time in the variance rather than the mean). The mean, by contrast, uses the standard inverse-variance weights because a weighted average of unbiased means is unbiased regardless of the correlation between the estimators — only the variance of a correlated combination needs the wider form.

**Fused across the Iberian Blocks, recomputed.** `A` (block `atlas`, e.g. `ripe-atlas-probes`, `mean = 0.125`, `variance = 0.021875`) and `B` (block `ioda`, e.g. an IODA family after a full-outage step, `mean = 0.599010`, `variance = 0.0023549`) belong to **different** Blocks, so they combine directly as independent information (no within-Block step):

```
info_A = 1/0.021875 = 45.714,  info_B = 1/0.0023549 = 424.65
fused mean     = (0.125 × 45.714 + 0.599010 × 424.65) / (45.714 + 424.65) = 0.55294
fused variance = 1 / (45.714 + 424.65) = 0.0021260
```

`fused mean = 0.553` lies between the smallest (`0.125`) and the largest (`0.599`) Family mean, as Requirement 20.9 requires, and `fused variance = 0.002126` is below *both* input variances — which is the correct and expected behaviour *across* independent Blocks (more independent evidence should narrow the interval), unlike the *within*-Block case above where narrowing below the best Family's variance is wrong because the Families are not independent.

**Dark_Share_Interval.** Computed exactly as in piece 4 (`dark-share/interval.ts`, shared module), from the fused mean and variance, widened to contain the estimate if needed, with `fullRangeNoBetaFit` and `intervalWidened` carried the same way (Requirement 20.6, 20.10).

**Magnitude.** `log10(population × fusedDarkShare × durationHours)` (Requirement 22.1), with its interval the image of the Dark_Share_Interval's lower and upper bound under the same formula, which is monotone increasing in the share, so the interval ordering is preserved (Requirement 22.2). No lower bound when the Dark_Share_Interval's lower bound is zero (Requirement 22.3: `log10(0)` is undefined, so the output states "unbounded" rather than `-Infinity`). No Magnitude at all when the Fused_Dark_Share itself is zero (Requirement 22.4) or when no population is given (Requirement 22.8). Labelled `"uncalibrated"` unless the caller passes an official figure for that Zone and Episode, in which case `"calibrated"` and the official `sourceId` are carried (Requirement 22.5, 22.6). No customer count is ever computed or returned (Requirement 22.7) — the only population-scaled figure is Magnitude itself, in person-hours, not a count of people.

**Cost and memory.** One division and one weighted sum per Block per Bin (shared Blocks structure with pieces 6 and 7); one division across Blocks. No state of its own.

## Levels

**Watch.** The Onset_Statistic (piece 6) crosses the Onset_Threshold upward (Requirement 21.1); this is also the Bin at which an Episode opens if none is already open (Requirement 36.1).

**Confirmed.** In addition to the Watch condition holding, at least two independent Blocks each have a Block_Statistic above the Block_Threshold `ln(1/blockErrorRate) = ln(20) = 2.9957` (Requirement 21.2, 21.13), with `blockErrorRate = 0.05` the committed initial value. "RIPE Atlas in one Block and IODA families in another, together reaching `confirmed`" (Requirement 21.10) is the case the registry's Block table is built to support: `ripe-atlas-probes` alone is Block `atlas`, and the three IODA families are Block `ioda` — two Blocks, so a joint Atlas+IODA signature can reach `confirmed` without any other Block. The grid/`grid-operator` and `grid-frequency` Blocks do not feed Confirmed directly as *detecting* evidence in the current registry (grid-frequency is `detects: no`; grid-operator *is* `detects: yes`), so a Zone seen only by the grid Family (one Block, `grid-operator`) can reach `watch` but not `confirmed` alone — it needs a second detecting Block.

**Kind word rule.** The Kind_Label uses "power outage" or "blackout" only when `kind = electrical` (Requirement 21.8); `internet_disruption` or `undetermined` are labelled as a disruption with "internet" or "cause undetermined" (Requirement 21.9). This rule is purely a function of `kind`, never of the Level or the raw statistics, so Property 16 below ("a label containing 'power outage' or 'blackout' belongs to a result whose kind is `electrical`") is checkable by construction from `kindLabel()`'s implementation alone.

**The diluted-Watch tension — numbers, then a decision.** Requirement 18.5's weighting (shared by pieces 6, 7, 9) splits a Block's weight across its Families by devices expected, or equally when none report devices expected. This is exactly right for combining *estimates* of the same underlying share (pieces 7, 9: a Family with no devices expected should not drag the average toward zero). But piece 6 reuses the *same* weights for the Block_Statistic that decides `watch`, and there a silent Family can be diluted below threshold by a normal Block-mate:

```
one Family alone:        cusum = 12.0  >= threshold 11.695   → would cross alone
same Family, 50/50 weight with a normal (cusum 0) Block-mate of equal devices expected:
  blockStatistic = 0.5 × 12.0 + 0.5 × 0 = 6.0   < 11.695      → does not cross
```

recomputed directly from the committed Onset_Threshold `11.695247021764184`. In the current registry this can only happen inside the `ioda` Block (its only multi-Family Block): if `ioda-active-probing` alone would cross but `ioda-telescope` and `ioda-search-traffic` are both reporting normal with comparable devices expected, the pooled Block_Statistic can fall back under threshold even though one Family, on its own, gave enough evidence. This is not purely theoretical — a borderline Family is exactly the case the Onset_Threshold is tuned for (one false alarm per 10,000 zone-hours), so Families that sit near the threshold are expected to occur. Two ways to resolve it:

1. **Accept the dilution as intended.** A Block's job is to avoid over-counting correlated evidence; requiring two or more Families of a Block to agree before the Block's statistic rises is consistent with that job, and `watch` is allowed to be a slower, more conservative signal than any one Family's CUSUM. This matches the literal text of Requirement 17.2 and 18.5 as written.
2. **Let `watch` trigger on `max` over Families of a Block, reserving the weighted-mean Block_Statistic for `confirmed`'s cross-Block count only.** This recovers "one family that detects is enough" for `watch` (`science.md` piece 6: "one family that detects is enough" is stated for the *zone* statistic crossing, not explicitly for the Block_Statistic, so this reading is defensible) at the cost of a second aggregation rule inside piece 6 alongside the shared `blockWeights`.

The design takes option 1, as Decision 44 accepts: the dilution is a known cost of not counting correlated witnesses twice, and `docs/METHOD.md` says so. Option 2 is not implemented. It would affect only Blocks with more than one Family, which today is `ioda` alone.

## Hindsight

Unchanged in substance from `science.md` and Requirement 23: once an Episode is closed and every late observation for it has arrived, `hindsightCurve()` (module `hindsight/hindsight.ts`) re-runs the exact same `updateZone` loop used for the real-time series, from the Episode's first Bin, with every late correction already applied — it is not a new recursion, and it uses none of the nine pieces differently than the live path (Requirement 23.4). Every Hindsight_Curve point is labelled `hindsight: true` (Requirement 23.2), the live series is left untouched (Requirement 23.3), and when no observation of the Episode arrived late, the Hindsight_Curve is bit-for-bit the live series apart from that label (Requirement 23.5) — which falls out of re-running the identical update loop on identical inputs (Requirement 24.1's determinism) rather than needing a special case.

## Order of one update

`zone-update.ts` runs these steps, in this order, once per Zone and Bin, for every Family of the Zone with an Observation or stored state:

1. **Classify each Witness.** Stale (no Observation newer than `maxAgeSeconds`), unreachable (caller-reported), no-baseline, baseline-too-short, no-spread, or usable. A duplicate Family in the Witness_Descriptors, a Family missing its Block id, detects flag or feeds-attribution flag, or an Observation naming an unknown Family returns the typed `EngineError` of Requirement 12 before anything else runs (Requirement 12.9–12.11).
2. **Late-data gate.** For an Observation on a Bin older than the Late_Window, return `"too late"` and stop for that Observation only; it does not block the rest of the zone update (Requirement 16.3). For an Observation inside the Late_Window, record it, restore the Zone's snapshot, and replay steps 3 to 13 for every Bin from the window start to now (Requirement 16.2) — this list is exactly what gets replayed.
3. **Update Fleet_Drift** (piece 2) for each Device_Family, from the Observation's device count, unless an Episode is open in the Zone at the start of the Bin, in which case it is left unchanged.
4. **Update the Baseline memory** (piece 1): push the Bin's value onto its slot ring or same-day window, unless an Episode is open at the start of the Bin, in which case the Zone's Baseline is frozen at its value from `episode.frozenBaselines` taken at `openedAt`.
5. **Compute each Family's Baseline** (piece 1) for this Bin, from the memory as of step 4 (or the frozen value): its kind (`hour_of_week` or `same_day`), its median and spread, and its `p0` for a Device_Family. Mark "no baseline" or "baseline too short" where they apply.
6. **Compute Evidence** (piece 3) for each Detecting_Family, and the level Evidence of each Attribution_Family that does not detect (frequency, routing level): device evidence (3a) from `n`/`k` and `p0`; heartbeat silence (3b) from each device's Gap_Ring, Usual_Interval and the Silence_Margin, folded into the same device-evidence formula; level evidence (3c) by computing, from the committed filter state of the previous Bin, the prediction, the standardised innovation `z` and the Evidence (for a frequency series the two-sided `E₂`, for attribution only), and by forming a **candidate** next state `(x, P)` with the gate applied (no Episode) or none (the candidate is the unchanged state). The candidate is not committed here. A stale, unreachable, no-baseline, baseline-too-short or no-spread Family gives 0 here and is listed accordingly. Evidence depends only on the state at the start of the Bin, so the Episode decision of step 10 cannot change it.
7. **Update each Family_Dark_Share** (piece 4) for each Detecting_Family that is a Device_Family: push this Bin's share onto its 5-share window, recompute the Jeffreys posterior mean and variance, and compute its Dark_Share_Interval. Level_Families get no Family_Dark_Share (Requirement 15.6).
8. **Update each Family's CUSUM** (piece 6): `cusum ← min(cap, max(0, cusum + evidence))`, track `cusumLastZeroBin`. Compute `blockWeights` for this Bin once (shared by steps 8, 9 and 12) and the Block_Statistic and Onset_Statistic from it.
9. **Run the hidden Markov forward step** (piece 7): combine this Bin's Evidence across Blocks with the same `blockWeights`, update `pOutage`.
10. **Episode lifecycle** (piece 7 / Requirement 36): open an Episode if the Level reaches `watch` this Bin and none is open; track `reachedHalf` and the peak Fused_Dark_Share for the Recovering_Label; close an Episode per the rule in "Piece 7" above; on open or close, cut every Family_Dark_Share's window (piece 4) and snapshot or clear the frozen Baseline and Fleet_Drift state. **Then commit the level filters**: each candidate `(x, P)` of step 6 becomes the state of its signal only if no Episode was open at the start of the Bin and none is open after this step. Otherwise the previous committed `(x, P)` stays (the Frozen_Filter of Requirements 14.14 and 14.19), which means that an Episode opening in this Bin freezes the filter as it was before the Bin, and an Episode closing in this Bin leaves it as frozen and the next Bin steps normally.
11. **Run the Attribution step** (piece 8). If the Episode has already decided, do nothing. Otherwise: for each Attribution_Family with a usable level value this Bin, add its Attribution_Weight (the mean Evidence of the demand signals for `grid`, the two-sided `E₂` for `grid-frequency`); add the Routes_Observation once per Episode when routing data exists and it has not been added yet; add a browser-battery weight when that family exists (none does yet); advance the statistic from zero at the Episode's opening Bin. At the first Bin where the statistic reaches a threshold, set the statistic to that threshold and fix the kind and `decidedAt`; the statistic and the kind are then held until the Episode closes. The start of the test is the opening Bin itself, so the Evidence of that Bin counts.
12. **Compute the Fused_Dark_Share** (piece 9) from this Bin's Family_Dark_Share figures only, combining within a Block by the `(Σ wᵢσᵢ)²` form and across Blocks by information addition, and its Dark_Share_Interval.
13. **Compute the Level, Alert, kind, Kind_Label and Magnitude** and assemble the `ZoneResult`: `watch`/`confirmed` from the Onset_Statistic and Block_Statistic thresholds, `alert` only at `confirmed`, the kind and label from the Attribution's frozen kind, Magnitude from the Fused_Dark_Share and its interval, the witness lists (used/stale/unreachable/no-baseline/baseline-too-short/no-spread), disagreements (Requirement 32), credit lines, and the Provisional flag from whether this Bin is inside the Late_Window.
14. **Advance the Late_Window**: when the oldest Bin inside it falls more than `L` Bins behind now, move the snapshot forward past it and mark it final (Requirement 16.6).

Steps 3 to 13 are exactly the sequence a late replay re-runs (step 2). Because every step reads only this Bin's Observations and the state carried from the previous Bin, replaying from a snapshot and walking forward in data order gives the same final state as having received every Observation on time (Requirement 16.4), and delivering the same Observation twice replays to the same state because step 2 replaces the stored value rather than accumulating it (Requirement 16.7).

### Late-data replay scope

Requirement 16.1 reads "per Family" ("THE Engine SHALL keep, per Family, the last `L` Bins and a copy of the state"), but the Late_Window and its snapshot are implemented **per Zone**, not per Family, and `EngineState.byZone[*].lateWindow` is accordingly a single structure per Zone. The reason: steps 9 to 12 of "Order of one update" combine every Family of a Zone — the Episode open/close decision, the Family_Dark_Share memory cut, and the Attribution statistic all depend on more than one Family's Evidence in the same Bin. A late Observation for one Family can flip whether the Zone's Episode was open in an earlier Bin, which changes the frozen-Baseline window and the dark-share cut for *every* Family of that Zone, not just the one whose Observation arrived late. A per-Family snapshot could replay that one Family's Evidence and CUSUM correctly in isolation, but it could not replay the Zone-level Episode and Attribution state that the late Evidence also affects, since those live outside any one Family's state. The snapshot therefore stores, per Zone: the `FamilyZoneState` of every Family in that Zone as of the window start (this includes the committed filter `(x, P)` of every level signal, frozen or not), plus `pOutage`, the Episode record (with `quietBins`) and the Attribution record (statistic, decided kind, `decidedAt`, `routesAdded`) as of that Bin, everything steps 3 to 13 touch. The replay decides everything again: whether and when an Episode opened or closed, which Bins therefore froze the filters and the baselines, whether and at which Bin the test first crossed a threshold, and so the held statistic and the kind. Frozen filters and the absorbed statistic are not special cases of the replay. They are the same recursion walked in data order, and a late observation can both unfreeze a Bin (an Episode that no longer opens) and freeze one (an Episode that now opens earlier). This is a rewording that Decision 39 accepted, not a behavioural gap: the per-Zone snapshot is a superset of what a per-Family snapshot would hold, and it reproduces the same final state (Requirement 16.4) for every case a per-Family snapshot would.

## CPU argument

Requirement 1.6 sets a budget of 5 ms median per zone update (one Zone, one Bin, all its Families), measured in Node and reported as a **proxy** for the 10 ms Worker budget — never claimed as a Worker measurement, because Workers use a different V8 build and a different GC schedule, and `apps/worker` is out of scope for this spec.

**Where the cost goes**, from the per-piece "Cost and memory" notes of parts 1 and 2, for one Zone with the nine reference Families (one per Block: `atlas`, `ioda` ×3, `routing`, `citizen-sensors`, `radio`, `grid-operator`, `grid-frequency`):

| Step | Per-Family cost | Dominant term |
| --- | --- | --- |
| Baseline (piece 1) | one median + one MAD of ≤ 8 (hour-of-week) or ≤ 60 (same-day) numbers | `O(60 log 60)` worst case, `ripe-atlas-probes` |
| Evidence, device (3a) | one `lnIncompleteBeta` call | 5 to 121 continued-fraction iterations (part 1, "Statistics primitives": worst case `n = 100,000` at the mean, not reached by any reference Family; the reference Families have `n` in the tens to low hundreds, so iteration counts sit near the 5–26 range) |
| Evidence, heartbeat (3b) | one median of ≤ 8 gaps per device, times the device count, plus one device-evidence call | linear in devices; `citizen-sensors` and `radio` have tens to low hundreds of devices on the Iberian fixture |
| Evidence, level (3c) | one predict/correct step, one `lnPhiDifference` | `lnPhiDifference`'s continued fraction for `z >= 3` (normal-tail branch), a handful of iterations |
| Dark share (piece 4) | one mean of 5 numbers, one `betaMeanVariance`, one `betaMatch`, ~40 bisection steps for the interval (each an `incompleteBeta` call) | the interval's bisection dominates: ~40 × (5–26 iterations) |
| Late data (piece 5) | amortised: 1 update; worst case (a Bin leaving a 12-Bin window): 1 replay of this whole table | only charged on the Bin a late Observation arrives |
| Onset (piece 6) | one `min`/`max`, one weighted mean per Block | O(Families per Block) |
| P(outage) (piece 7) | one `exp`, one division | O(1) |
| Attribution (piece 8) | one `ln` or reused level-Evidence value per Attribution_Family | O(Attribution_Families) |
| Fused dark share (piece 9) | one division per Block, one across Blocks | O(Blocks) |
| Levels/Magnitude | comparisons, one `log10` | O(1) |

The interval's ~40 `incompleteBeta` evaluations, run twice per Bin (once for the Family_Dark_Share of each Device_Family, once more for the Fused_Dark_Share), are the single largest line item; at roughly 20 floating-point operations per continued-fraction iteration (part 1) that is on the order of `40 × 20 × 2 ≈ 1,600` operations for the intervals alone, against a 5 ms budget — several orders of magnitude of headroom on a modern Node build, which is why the benchmark script (`scripts/validate/benchmark.ts`) measures the actual wall-clock median on the reference benchmark input (the 9-Family Iberian Zone) rather than relying on this operation count, and why the Validator fails the build if the measured median exceeds 5 ms (Requirement 1.6) rather than trusting this table alone.

**What the benchmark measures and reports.** `scripts/validate/benchmark.ts` runs `updateZone` 1,000 times on the same fixed input (warm V8, JIT settled after the first ~50 runs, which are discarded), takes the median wall-clock time per call, and writes it into the Scoreboard labelled `"Node CPU proxy for the Cloudflare Worker budget, not a Worker measurement"` (Requirement 1.6). The Validator exits non-zero if the median is at or above 5 ms.

## Inconsistencies found in part 2

1. **Onset_Threshold calibration direction.** Settled by Decision 45 (the multiplier stays) and fixed in piece 6: `raisedThreshold = thr × max(1, thr_empirical / thr)`, with `thr_empirical` read from upward crossings in the weeks 2 and 3 windows.
2. **The Episode-close rule when `P(outage)` never reaches one half.** Settled by Decision 40 and Requirement 36.7: such an Episode closes after `episodeQuietBins = 3` consecutive Bins with the Onset_Statistic below the Onset_Threshold.
3. **Absorption of the Attribution statistic.** Settled by Decision 41: the statistic itself is held at the threshold at the first crossing, and so is the answer, until the Episode closes. A late observation can change both only through the replay.
4. **Multi-signal grid weight and the frequency rise case.** Settled by Decisions 42 and 43: only demand series give Evidence, with equal weights, and frequency is two-sided and feeds attribution only.
5. **The diluted-Watch tension inside a multi-Family Block.** Accepted by Decision 44 (see "Levels"); affects only the `ioda` Block today.
6. **`D` is not a bound on Evidence.** Renamed `levelDropScale` (Drop_Scale) by Decision 36. The Iberian demand drop (`z = -41.1`, `E = 355.5` at rest, 346.1 with the filter run over the fixture) shows it on real data.
7. **The SPRT's per-Bin accumulation versus the "counts once" principle.** Described under "Dependence" in piece 8. The formula is unchanged (Decision 37) and the statistic is a decision score, not a calibrated ratio.

## Reference statistics in the engine

The Reference_Statistics are pure functions, declared with the structural input types of "Public types", that reproduce `reference/METHOD.md` exactly. They do not use the Detector_Settings, the Baseline of piece 1, or any of the nine pieces — they are a separate, simpler computation kept in the same package only because `reference/METHOD.md` says the acceptance gate must run on adapter output, and the engine is where adapter output is turned into typed data without an adapter import (Decision 1).

### Function signatures

```ts
// reference-statistics/probe.ts
export interface ProbeWindow {
  readonly startUtc: number;              // s
  readonly count: number;                 // distinct devices with a down event in [s, s+1200)
  readonly operators: number;             // distinct non-null asn among them
}
export interface ProbeStatistic {
  readonly peakDisconnected20min: number;
  readonly peakWindowStartUtc: number;
  readonly operatorsInPeak: number;
  readonly peakShare: number | null;      // null when probesConnected is 0
  readonly baselineMedian20min: number;
  readonly windows: readonly ProbeWindow[]; // all 93, for the control/settings table
}
export function probeStatistic(
  downEvents: readonly { readonly deviceId: string; readonly t: number; readonly asn: string | null }[],
  probesConnected: number,
  onset: number,
): ProbeStatistic;

// reference-statistics/observatory.ts
export interface ObservatorySeriesResult { readonly datasource: string; readonly ratio: number | null }
export function observatoryStatistic(
  series: readonly { readonly datasource: string; readonly from: number; readonly step: number; readonly values: readonly (number | null)[] }[],
  onset: number,
): readonly ObservatorySeriesResult[];
// called once per week offset K in {0,1,2,3} with onset - K * 7 * 86400, per Requirement 5.5 / 31.3

// reference-statistics/routing.ts
export interface RoutingResult { readonly v4Prefixes: number | null; readonly originNetworks: number | null }
export function routingStatistic(
  v4PrefixesPoints: readonly { readonly t: number; readonly v: number | null }[],
  originNetworksPoints: readonly { readonly t: number; readonly v: number | null }[],
  onset: number,
): RoutingResult;

// reference-statistics/control.ts
export interface ControlQuantiles { readonly p50: number; readonly p90: number; readonly p99: number; readonly max: number }
export function controlStatistic(peakShares: readonly number[]): ControlQuantiles; // peakShares already filtered to non-null
export interface SettingsTableRow {
  readonly minShare: number; readonly minProbes: number; readonly minOperators: number;
  readonly detected: readonly string[];   // country codes, sorted
  readonly falseAlarms: number;
}
export function settingsTable(
  affected: readonly { readonly cc: string; readonly peakShare: number | null; readonly peakDisconnected20min: number; readonly operatorsInPeak: number }[],
  controls: readonly { readonly cc: string; readonly peakShare: number | null; readonly peakDisconnected20min: number; readonly operatorsInPeak: number }[],
): readonly SettingsTableRow[];

// reference-statistics/heartbeat.ts
export interface HeartbeatStatistic {
  readonly devices: number; readonly reportingBefore: number; readonly reportingAfter: number;
  readonly silentShare: number | null; readonly medianLastReportOffsetSeconds: number | null;
}
export function heartbeatStatistic(
  reports: readonly { readonly deviceId: string; readonly t: number }[],
  devices: number,
  onset: number,
): HeartbeatStatistic;

// reference-statistics/grid.ts
export interface GridStatistic {
  readonly medianBefore: number | null; readonly minAfter: number | null;
  readonly minOverNormal: number | null; readonly missingAfter: number;
}
export function gridStatistic(points: readonly { readonly t: number; readonly v: number | null }[], onset: number): GridStatistic;
export interface FrequencyStatistic { readonly minHz: number; readonly minAtUtc: number; readonly secondsFromOnset: number; readonly medianHz: number }
export function frequencyStatistic(points: readonly { readonly t: number; readonly v: number | null }[], onset: number): FrequencyStatistic;
```

Every function above is pure, takes `onset` as an explicit argument (never reads the clock), and returns `null` exactly where Requirements 4.7, 5.4, 6.3, 8.5/8.7, 9.3 say to, never `0` or `NaN`.

### Earlier-week reference statistics (Requirement 38)

`reference/earlier-weeks.json` holds the figures of the committed earlier-week RIPE Atlas pairs. They are computed with the same `probeStatistic`, called once per zone with the onset moved back by whole weeks, so the window is `[onset - K × 7 d - 5 h, onset - K × 7 d + 3 h)`, 93 windows of 20 minutes at a 5-minute step, ties to the later window (Requirement 38.1). Nothing in the probe statistic changes. What is new is which countries are zones.

**Earlier_Week_Control_Zone.** Every country with at least 10 probes of status `Connected` in `probes.minus<K>w.json.gz` of that day, the Event's own Affected_Zones included (Requirement 38.2). It is a different set from the R7 Control_Zone, which excludes the Affected_Zones, takes the Event window itself and has its own count (`control.windows`, 1,033 windows, 8,264 zone-hours). The two sets have different names in every type and in every output field, and no function receives both (Requirement 38.9). The threshold 10 is a constant of the reference procedure, written in `earlier-weeks.ts` with the line of `METHOD.md` it comes from, and is not a Detector setting.

```ts
// reference-statistics/earlier-weeks.ts
export interface EarlierWeekZoneInput {
  readonly cc: string;                       // ISO 3166-1 alpha-2
  readonly probesConnected: number;          // Connected probes of this country in the archive of that day
  readonly downEvents: readonly { readonly deviceId: string; readonly t: number; readonly asn: string | null }[];
  readonly affectedInEvent: boolean;         // cc is listed for the Event in reference/events.json
}
export interface EarlierWeekZone {
  readonly event: string;
  readonly week: 1 | 2 | 3;
  readonly cc: string;
  readonly affectedInEvent: boolean;
  readonly probesConnected: number;
  readonly peakDisconnected20min: number;
  readonly peakShare: number | null;         // never null here, because probesConnected >= 10
  readonly operatorsInPeak: number;
  readonly peakWindowStartUtc: number;       // epoch seconds; the lab shows ISO 8601
}
/** Drops the countries with fewer than 10 Connected probes, then runs probeStatistic(downEvents, probesConnected, onset - week * 604800). */
export function earlierWeekZones(
  event: string, week: 1 | 2 | 3, onset: number, zones: readonly EarlierWeekZoneInput[],
): readonly EarlierWeekZone[];                // ordered by cc ascending

export interface EarlierWeekSettingsRow {
  readonly minShare: number; readonly minProbes: number; readonly minOperators: number;
  readonly falseAlarms: number;                // zones meeting all three conditions
  readonly ofWhichInAffectedCountries: number; // of those, zones with affectedInEvent
}
export interface EarlierWeeksSummary {
  readonly windows: number;                    // zones over all Events and weeks
  readonly zoneHours: number;                  // windows × 8
  readonly weeks: readonly { readonly event: string; readonly week: 1 | 2 | 3; readonly windowStartUtc: number; readonly windowEndUtc: number; readonly zones: number; readonly zoneHours: number }[];
  readonly peakShareQuantiles: ControlQuantiles;          // controlStatistic over every peakShare, R7.3 rule
  readonly settings: readonly EarlierWeekSettingsRow[];   // the eight rows of Requirement 7.4, same order
  readonly affectedCountriesInEarlierWeeks: readonly EarlierWeekZone[]; // affectedInEvent only, ordered by event, week, cc
  readonly highestPeaks: readonly EarlierWeekZone[];      // 25, by peakShare desc, then event, week, cc ascending
}
export function earlierWeeksSummary(zones: readonly EarlierWeekZone[]): EarlierWeeksSummary;
```

`earlierWeeksSummary` is a fold over the flat list of zones, so it is order independent (Property 34). A zone meets a row when `peakShare >= minShare`, `peakDisconnected20min >= minProbes` and `operatorsInPeak >= minOperators`, the same three conditions as `settingsTable`. `ofWhichInAffectedCountries` counts, among the zones that meet them, those with `affectedInEvent`, and the Validator adds those zones to the total as well, as the reference does (Requirement 47.6). The string order of the Event id is the order of "by Event".

**What must come out** (`reference/earlier-weeks.json`, compared under Requirement 38.8): `windows = 3,123` (week 1: 1,041 zones, week 2: 1,042, week 3: 1,040), `zoneHours = 24,984`, `peakShareQuantiles = { p50: 0.023, p90: 0.091, p99: 0.247, max: 0.505 }`, the eight `falseAlarms` counts (325, 187, 155, 98, 48, 35, 18, 14) with their `ofWhichInAffectedCountries` (2, 0, 1, 0, 1, 0, 0, 0), 33 rows of `affectedCountriesInEarlierWeeks`, and the 25 `highestPeaks`. Counts, window starts and lists must be equal; the ratios (`peakShare`, the quantiles) lie within 0.02.

**Hand-checkable example** (`earlier-weeks.test.ts`, each figure read from the committed reference file and checked against the fixture by hand):

- Iberia, week 1, `ES`. The Assumed_Onset is 2025-04-28T10:33:00Z, so the window is `[2025-04-21T05:33:00Z, 2025-04-21T13:33:00Z)`. The reference peak window starts 09:38:00Z, which is `a + 14,700 s`, window index 49 of 93 (an odd index, so it is not one of the non-overlapping windows used for `baselineMedian20min`). The peak holds 4 distinct probes of 247 Connected: `4 / 247 = 0.01619`, printed 0.016, with 2 operators. It meets none of the eight rows (the lowest `minShare` is 0.05), so it adds nothing to `falseAlarms`.
- Chequia, week 2, `PH`: 53 of 105, `53 / 105 = 0.50476`, printed 0.505, 2 operators. It is the highest peak of all 3,123 zones, so it is `max`. It meets the four rows with `(3, 2)` (`53 >= 3`, `2 >= 2`) and none of the four rows with `(5, 3)` (`2 < 3`).
- Bangladesh, week 2, `TJ`: 5 of 10, `5 / 10 = 0.5`, but one operator, so it meets no row. It is a zone only because it has exactly 10 Connected probes (`>= 10`).
- Argentina, week 3, `KZ`: 28 of 58, `28 / 58 = 0.48276`, printed 0.483, 3 operators. It meets all eight rows.

Weeks 2 and 3 hold 8,336 + 8,320 = 16,656 zone-hours, and week 1 holds 8,328. The Validator reuses these figures for Requirement 47 (see "Calibration and measurement windows").

**Limits of the lab.** `loadEntries` of the lab reads only `earlierWeeks.week<K>.{week, zones, zoneHours}` per Event and the 25 `highestPeaks`. The top-level figures (`windows`, `zoneHours`, `peakShareQuantiles`, `settings`, `affectedCountriesInEarlierWeeks`) are not in the lab's lists. They are compared by `npm run validate` only, and are not in the Engine_Statistics_Table (it is keyed by Event).

### Wiring (`scripts/validate/wiring.ts`)

`wiring.ts` is the only module that imports both `@flatline/adapters` and `@flatline/engine`. For each of the 13 Events in `reference/events.json` it: loads the adapter output for every fixture file of that Event, groups device-witness down events by country into the `downEvents`/`probesConnected` shape, groups IODA series by `datasource`, groups RIPEstat points by `v4_prefixes_ris`/`asns_ris`, groups Sensor.Community and WSPR reports by device and zone, and groups energy-charts/Red Eléctrica/frequency points by signal name — then calls the Reference_Statistics functions above and the full detector (`zone-update.ts`) with the same data reshaped into `DeviceObservation`/`LevelObservation`/`HeartbeatReport`/`RoutesObservation`. It writes nothing; `scoreboard.ts` (the two files of `validation/`) and `statistics-table-writer.ts` (the one generated Engine module) are the only writers. For the earlier weeks it also builds, per Event and K, the `EarlierWeekZoneInput` list: it reads `probes.minus<K>w.json.gz` and `connections.minus<K>w.json.gz` with the RIPE Atlas adapter, counts `Connected` probes per country, keeps the `disconnect` records of probes that have a country, and sets `affectedInEvent` from the `countries` of `reference/events.json`. It passes each Zone-window with its IODA Families (`ioda-controls.ts`) and grid Families to the detector as one input, so the two Blocks sit in one zone update.

### Fixture discovery (`scripts/validate/fixture-discovery.ts`)

For each Event `e` and each `K` in 1, 2, 3:

- **IODA earlier weeks:** for each country `CC` listed for `e`, look for `fixtures/ioda/<e>/<CC>.minus<K>w.json`. Present or absent independently per country; a missing file means that country's earlier-week observatory comparison is `"not run"` for that `K` (Requirement 31.1, 31.5).
- **RIPE Atlas earlier weeks:** look for the pair `fixtures/ripe-atlas/<e>/connections.minus<K>w.json.gz` and `fixtures/ripe-atlas/<e>/probes.minus<K>w.json.gz`. **Both are required.** If exactly one of the pair is present, the Earlier_Week_Control for that `e`/`K` is `"not run"` and the Validator names the absent file (Requirement 31.6); if both are present, every country with at least 10 `Connected` probes in `probes.minus<K>w.json.gz` — including the Event's own Affected_Zones — becomes an Earlier_Week_Control, read with the same adapter and format as the Event-window files, over the window `[onset - K × 7 days - 5 h, onset - K × 7 days + 3 h)` (Requirement 31.3, 31.4).

Discovery adds no code path per file found: a `minus4w` pair would need a code change (`K` ranges over 1, 2, 3 only, per Requirement 31), but discovery globs the fixed `K` range for every Event of `reference/events.json` and not a list of known files, so a pair that is added or restored is picked up with no code change, and its zone-hours go to the group that Requirement 47 gives its week (Requirement 31.7).

**The 39 RIPE Atlas pairs are committed, so "not run" is a failure for them** (Requirement 31.9). For 13 Events × 3 weeks, any pair that is absent or half present is reported `"not_run"` with the missing file named, and the Validator then sets the overall result to `fail` (not `partial`) and exits 1. This is the one place where "not run" is not a normal state. The IODA files stay git-ignored, so their absence is `"not run"` and `"partial"` as before. The Scoreboard lists the witnesses each Earlier_Week_Control used (Requirement 31.8): `ripe-atlas` always, `ioda` when `controls.minus<K>w.json` is present, and a grid witness when an Event has one.

### IODA controls (Requirement 39)

Each window of an Event has one multi-country IODA response: `fixtures/ioda/<event>/controls.json` for the Event window and `controls.minus<K>w.json` for K = 1, 2, 3, which is four files per Event and 52 in all. They are git-ignored like the other files of `fixtures/ioda/`, and the Validator writes no payload from them (Requirement 39.6). On this machine all 52 are present, and a real response has `error: null`, `data` as a flat list of series, and per series `entityType: "country"`, `entityCode`, `datasource`, `from`, `until`, `step`, `nativeStep` and `values` (87 countries and 695 series for the Iberia window). Countries differ in how many datasources they have: for Iberia `merit-nt` is present for 86 of 87 countries, and the 2022 and 2023 windows have 5 datasources against 8 in 2025 (`ping-slash24-loss`, `ping-slash24-latency` and `mozilla` are absent).

**Reading by `entityCode`.** `parseSignals(input, zone)` of the IODA adapter used to give every series of the response the zone it is called with. It now carries one guard: a series whose `entityCode` is not that zone is not assigned to it and comes back skipped with the reason `entity_mismatch`, so a control file can never put a foreign country's series into a Zone. The selection of countries stays in the Validator, as follows. `scripts/validate/ioda-controls.ts` holds `selectCountry(response, cc)`, which returns a response of the same shape (`{ data, error }`) that keeps only the series whose `entityCode` equals `cc`, and the Validator then calls `parseSignals(selected, cc)`. The adapter guard is a second line of defence and the only adapter change besides the registry (Requirement 39.2).

**Missing is not zero** (Requirement 39.4, 39.5):

| Case | Result |
| --- | --- |
| `controls*.json` absent | every Zone-window of that Event and week has the atlas Block only; the figures that need IODA are `"not run"`, the file is named, and the Engine still answers (Requirement 39.11) |
| Country `cc` has no series in the response | the Zone-window has no IODA Families; they are listed under "no data", not zero |
| Country has some datasources only (`merit-nt` missing, or the three 2025-only datasources in a 2022 or 2023 window) | each absent signal is a missing series: no value, no Evidence, and the Family is listed as without data for that window |
| A value inside a series is `null` | a missing Bin (Requirement 14.5); the filter predicts and does not correct |
| `error` is not null, or the file is not valid JSON | `adapter_error` with the file named, apart from `"not_run"` |

**Zones.** The Zone list of a controls window is the Earlier_Week_Control_Zone list (or, for `controls.json`, the R7 Control_Zone list plus the Affected_Zones) of the same window, and it was the list that `fixtures-fetch` used to build the request, so the two agree. A Zone-window with RIPE Atlas and IODA data has two independent Blocks (`atlas`, `ioda`) and can reach `confirmed`. With one Block it cannot (Requirement 39.3).

**The fetch script** (`scripts/fixtures-fetch`, Requirement 39.7 to 39.10). `buildJobs` gains `buildControlJobs(events, countriesOf)`. For each Event and each of the four windows (the Event window and K = 1, 2, 3), `countriesOf` reads `fixtures/ripe-atlas/<event>/probes[.minus<K>w].json.gz` and returns the country codes with at least 10 `Connected` probes, in ascending order. One job is made per window: `https://api.ioda.inetintel.cc.gatech.edu/v2/signals/raw/country/AR,AL,...?from=<a>&until=<b>`, with the codes joined by commas, `from = onset - K × 7 d - 5 h` and `until = onset - K × 7 d + 3 h`, written to `fixtures/ioda/<event>/controls[.minus<K>w].json`. That is 13 × 4 = 52 requests. The existing rules stay: a file that exists is skipped, a pause of `PAUSE_MS` between requests to one host, `wx` write that never overwrites.

- **Timeout.** `FetchDeps` gains `timeoutMs`, and `run` passes `AbortSignal.timeout(timeoutMs)` to each `fetch` call. `main.ts` sets 120,000 ms for the controls jobs (each takes about 30 s; Requirement 39.9), and keeps the existing behaviour for the other jobs. A request that times out is a failure with status `"timeout"`.
- **Failure.** A failed request, or a window whose probe file is absent so that no country list can be made, is added to `failures` with the Event and the window (`controls.minus2w`) in its text, the other windows go on, and `exitCodeFor` returns non-zero at the end (Requirement 39.10). Its test uses a fake `fetch` that returns a 500 for one window and a delayed promise for another, so no network is used.
- **No credential and no secret** are involved; the existing `SOURCEAPP` convention is kept where the host asks for it.

### Grid fixtures by name (Requirement 45)

Discovery globs three fixed patterns for each Event `e` of `reference/events.json`: `fixtures/energy-charts/<e>/public_power.<cc>.json` (the Zone is `<cc>` upper-cased, and it must be a valid ISO 3166-1 alpha-2 code, else the file is an error that names it), `fixtures/energy-charts/<e>/frequency.json` and `fixtures/ree/<e>/demand.json`. Only `iberia` has them today. A folder added for another Event is used for the detector run and for attribution with no code change. It is compared with nothing in `reference/`, which holds grid figures for Iberia only (Requirement 45.5), so there is no `"not run"` for a missing reference of such an Event.

- **No grid witness.** An Event with none of the three patterns present has no attribution-feeding grid Family, so the kind stays `undetermined`. The routes observation counts once per Episode and its weight (+0.5947 or -1.6740, piece 8) is far below the threshold `ln 99 = 4.595`, so routes alone never decide a kind. The Scoreboard says which Events had a grid witness.
- **Counting.** `scoreboard.json` field `gridWitnessEvents` lists the Event ids that have at least one of the three, and `headline.eventsWithGridWitness` is its length. The attribution figures of Requirement 26.5 are split by `withGridWitness` and `withoutGridWitness`.
- **Frequency without a registered Zone.** A `frequency.json` serves the Zones that the registry declares for it (Requirement 42.6). For a Zone it does not serve it adds no Evidence and is not borrowed (Requirement 30.12).

### "Not run" and partial result rules

A single comparison (one field, one Event, one `K`) is `"not run"` when:

1. its fixture file is absent (Requirement 10.7, 31.5, 31.6, 39.11), or

   The rule has one exception, set by Requirement 31.9: a RIPE Atlas earlier-week pair is committed, so its absence (either file of the 39 pairs) is reported as `"not_run"` for the comparison and is then counted as a failure of the gate, not as `"partial"`. Absent IODA files (`<CC>.minus<K>w.json`, `controls*.json`) stay `"not_run"` and `"partial"`. When `controls*.json` is absent the controls hold the atlas Block only, and the Scoreboard says so in a sentence at the top of its false-alarm section (see "Control accounting"). A detection or false-alarm figure that depends on an absent calibration window is `"not run"` and no factor is substituted (Requirement 47.7).
2. it is `iberia2025OtherWitnesses`, which is never compared (Requirement 10.5) — reported separately as "not computed by `reference/METHOD.md`", not as "not run".

When **every** comparison that could run has passed and **at least one** comparison is `"not run"`, the overall Validator result is `"partial"`, and the Scoreboard names the missing fixtures (Requirement 10.8). When any comparison that did run fails its tolerance, the result is a failure regardless of how many others are `"not run"` (a "partial" result is never used to mask a real mismatch).

An **Adapter_Error** — the adapter itself cannot parse a fixture it found — is reported as an error naming the file, kept apart from both `"not run"` (file absent) and a mismatch (file present and parsed, value wrong) (Requirement 10.12).

### Exit codes

| Exit code | Meaning |
| --- | --- |
| 0 | Every comparison that could run passed, and no comparison is `"not run"`. Benchmark under 5 ms. |
| 1 | At least one comparison failed its tolerance (a mismatch), or an earlier-week RIPE Atlas pair that is committed is absent or half present (Requirement 31.9), or the benchmark is at or above 5 ms (Requirement 1.6), or detection in the Scoreboard misses an Event under the Detector_Settings in a way the Validator is configured to fail on. A window in both window lists (Requirement 47.5) and an Engine_Statistics_Table that changes when `reference/` is altered (Requirement 41.9) are failures of the Validator's own tests, not run results. |
| 2 | A structural failure before any comparison could run: a missing required fixture that is not covered by a "not run" rule (e.g. the main Event-window fixtures, as opposed to the optional earlier-week ones), an Adapter_Error, a `DetectorSettings` that fails `settings.test.ts`'s checks (unknown kind, missing meaning sentence, cadence-floor file absent), or an `EngineError` from malformed wiring. |

A `"partial"` result (some comparisons `"not run"`, all that ran passed) still exits 0: "not run" is not a failure, it is an honest statement that the comparison could not be attempted (Requirement 10.7's "SHALL not count it as passed" governs the Scoreboard's bookkeeping, not the exit code — a 0 exit with a `"partial"` label is how Decision 9 "the partial run" is implemented).

### Heartbeat comparison on the Iberian Event

Requirement 26.20 asks the Validator to compare, on the Iberian Event, the heartbeat statistic of `reference/METHOD.md` (`silentShare` from `heartbeatStatistic`, Requirement 8) with the Detector's own silent count (devices with a Known_Rhythm that are Silent_Devices, piece 3b), side by side with the Silence_Margin used. The two are expected to differ: `heartbeatStatistic` uses the fixed windows `reportingBefore`/`reportingAfter` with no notion of a device's own rhythm, while piece 3b's `Usual_Interval` and `Silence_Margin` adapt per device. The Scoreboard reports both numbers and the Silence_Margin (3, the committed value) next to them, with no tolerance between them — they are not required to match, only to be shown together so a reader can judge whether the adaptive rule is more or less conservative than the fixed-window reference measure on this Event.

## The engine statistics export (Requirement 41)

`mcp/outage-lab` has a `compare` tool that asks the Engine for one statistic of one Event and sets it against the reference target. The lab fixes the shape of the question, and the Engine meets it without reading a file.

### What the lab expects

`compare-tool.ts` loads the package by the bare name `@flatline/engine` at call time (`import(specifier)`), reads the export `engineStatisticsFor`, and calls it synchronously as `fn(eventId, name)`. It passes `name = args.statistic` when the lab's list holds exactly one entry for the name given, and the zone-qualified name `<ZONE>.<statistic>` for each entry when several Zones carry it. A missing package, a missing build or a missing export gives `not-built-yet`. A return value of `undefined` gives `no-engine-value` (and when that is the only comparison, the whole answer is `no-engine-value`). The lab decides the comparison from its own entry (`entry.kind` of the reference), not from the `kind` the Engine returns: `number` and `count` need a finite number (a count must be exactly equal, a number within 0.02), a `windowStart` given as a number of epoch seconds is turned into ISO 8601 before it is compared for equality, and a `list` is compared as JSON. The `kind` of the return value is therefore informative and the Engine still sets it correctly (Requirement 41.4).

```ts
// statistics/engine-statistics.ts  (exported from src/index.ts; the names below are the lab's)
export type EngineStatisticValue =
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "count" | "windowStart" | "list"; readonly value: number | string | readonly unknown[] };

export function engineStatisticsFor(eventId: string, statistic: string): EngineStatisticValue | undefined;
```

**Resolution rule** (Requirement 41.2, 41.3). The table of an Event is a record from a name to a value. A name is either zone-less (`earlierWeeks.week1.zones`) or qualified (`ES.peakShare`, `PT.earlierWeeks.highestPeaks.week2.peakShare`, `ES-CN.sensorCommunity.devices`), the same string the lab builds as `qualified(entry)`. Zone-less names exist only for the earlier-week figures of an Event. Every other name is qualified.

1. If `table[event]` has the name as a key, return that value.
2. Otherwise collect the keys that end with `.` plus the name and whose remaining prefix holds no dot (a zone id has none). If exactly one exists, return its value. If none or several exist, return `undefined`.
3. An unknown Event, an unknown name, a name of `iberia2025OtherWitnesses` (never computed) or a statistic that the Reference_Statistics returned as `null` has no key, so the answer is `undefined`.

The lookup is a property read plus at most one scan of a few hundred keys. It is not on any Worker path.

### Where the names and kinds come from

`reference-statistics/flatten.ts` is a pure function `flattenStatistics(event, results): readonly { name, kind, value }[]` that turns the typed results of the functions above into the lab's names. It is the only place where the naming convention lives, and it follows `loadEntries` of the lab:

| Typed result | Name in the table | Kind |
| --- | --- | --- |
| `ProbeStatistic` field, per Zone | `<ZONE>.peakShare`, `.peakDisconnected20min`, `.peakWindowStartUtc`, `.operatorsInPeak`, `.probesConnected`, `.baselineMedian20min` | `number` for `peakShare` and the median, `count` for counts, `windowStart` for the window start |
| `observatoryStatistic`, per Zone | `<ZONE>.observatoryMinOverNormal.<datasource>`, `<ZONE>.observatoryNormalWeeks.minus<K>w.<datasource>` | `number` |
| `routingStatistic`, per Zone | `<ZONE>.routingMinOverNormal.v4Prefixes`, `.originNetworks` | `number` |
| heartbeat statistics (Iberia), per Zone | `<ZONE>.sensorCommunity.devices`, `.reportingBefore`, `.reportingAfter`, `.silentShare`, `.medianLastReportOffsetSeconds`, and the same five under `wspr` | `count` for the three counts, `number` for the other two |
| grid statistics (Iberia), per Zone | `<ZONE>.energyCharts.series.<Load, Nuclear, Solar, Wind onshore, Fossil gas>.<medianBefore, minAfter, minOverNormal, missingAfter>`, `<ZONE>.energyCharts.frequency.<minHz, minAtUtc, secondsFromOnset, medianHz>`, `<ZONE>.redElectrica.realDemand.<medianBefore, minAfter, minOverNormal, missingAfter>` | `count` for `missingAfter`, `number` for every other leaf, including `minAtUtc` and `secondsFromOnset`, because the lab classes a numeric leaf by its name |
| earlier weeks, per Event | `earlierWeeks.week<K>.week`, `.zones`, `.zoneHours` | `count` |
| earlier weeks, highest peaks | `<CC>.earlierWeeks.highestPeaks.week<K>.<leaf>` for `probesConnected`, `peakDisconnected20min`, `peakShare`, `operatorsInPeak`, `peakWindowStartUtc`, `week` | by leaf |

The leaf names that are counts are the set that `target-tool.ts` uses (`COUNT_LEAVES`). The Validator test of Requirement 41.14 takes every name that the lab lists through `loadEntries`, asks `engineStatisticsFor` for it, runs `compareValues` of the lab, and checks that the result equals the Validator's own comparison for that statistic. A name in the lab's list that the table lacks and whose Reference_Statistic was computed is a test failure, so the naming cannot drift without notice. Values are written after the rounding that `reference/METHOD.md` states (three decimals for ratios).

### The Engine_Statistics_Table and its purity

`generated/engine-statistics-table.ts` starts with a header that names `scripts/validate/statistics-table-writer.ts` and the input files of the run (Requirement 41.7), and holds one exported constant:

```ts
// generated/engine-statistics-table.ts  (no import, no function, no side effect)
import type { EngineStatisticValue } from "../statistics/engine-statistics.ts";   // type-only import, erased
export const ENGINE_STATISTICS_TABLE: Readonly<Record<string, Readonly<Record<string, EngineStatisticValue>>>> = {
  iberia: { "ES.peakShare": { kind: "number", value: 0.724 }, /* ... */ },
  /* one key per Event */
};
```

- **Written from computed values.** `statistics-table-writer.ts` receives the output of `flattenStatistics` from this run. It never opens a file of `reference/`, so a value that matches the reference does so because the Reference_Statistics computed it. It writes every statistic that was computed, including one that does not match, and leaves out one that could not be computed because a fixture is absent (Requirement 41.8). The test of Requirement 41.9 copies `reference/` to `.cache/`, changes one value, runs the table computation, and asserts that the output text is identical.
- **Committed, and rewritten only by `npm run validate`.** A fresh checkout holds the table of the last run, so the lab answers without a first run. Until `validate` has run once the table is `{}` and the lab answers `no-engine-value`.
- **Size.** The lab lists 811 values for the 13 Events (486 from `expected.json`, 58 from `iberia-witnesses.json`, 267 earlier-week values), and the 20 of them under `iberia2025OtherWitnesses` are never computed, so they are not in the table. As compact JSON, the names and values of that set take 36,228 characters (measured by reading `reference/` once while writing this design, with a throwaway script, to size the file and not to feed it). The committed file is that data written one entry per line, so it is expected to stay under 80 KB, and the writer prints the size it wrote.
- **Out of Worker and browser bundles.** `packages/engine/package.json` gets `"sideEffects": false`. The table is a module-level constant with no call at load, and its only importer is `engine-statistics.ts`, whose only export is a function that no application calls. A bundler that follows ES imports (Vite/Rollup for `apps/web`, esbuild inside wrangler for `apps/worker`) therefore drops both modules from a bundle that imports other names from `@flatline/engine`. `scripts/validate/bundle-leak.test.ts` proves it: it bundles a one-line entry that imports `updateZone` from the built package with esbuild (already a dependency of both tools), and asserts that the output holds neither the key `"ES.peakShare"` nor the header line of the table. If that test ever fails, the fix is to move the export to a subpath (`@flatline/engine/statistics`) and to keep the root export as a re-export that the lab still resolves, and not to hide the table by a runtime check.
- **Built, then resolved by the lab.** `@flatline/engine` resolves, through the npm workspace link, to `packages/engine/dist/index.js`. The lab therefore sees a new table only after the Engine is built again. `npm run validate` is specified to build the Engine, run, write the table and build once more (`tsc -b` is incremental), so that `compare` answers from what the run just computed. Tests that call `compare` on the real repository do not need a built `dist`: the Vitest configuration resolves `@flatline/engine` to `packages/engine/src/index.ts` (Decision 58). Only the lab server started by `npm run mcp` runs on `dist`, and that script builds the Engine first.

### The tests of the lab that change

The task that adds the export and the committed `validation/scoreboard.json` updates tests of `mcp/outage-lab/src`. `compare-tool.ts` and `scoreboard-tool.ts` do not change.

| Test | Today | After |
| --- | --- | --- |
| `server.test.ts`, "compare answers not-built-yet as a normal answer while the engine has no export" | status `not-built-yet` on the real repository | renamed "compare answers ok with the built engine"; calls `compare` with `{ event: "iberia", statistic: "peakShare" }`; expects `isError` not true, `status: "ok"`, two comparisons (`ES` and `PT`), every comparison with `certainty: "reference"` and `pass: true` |
| `server.test.ts`, "scoreboard answers not-built-yet as a normal answer while the file is absent" | file absent, `not-built-yet` | renamed "scoreboard answers ok with the headline of the committed file"; expects the file to exist, `status: "ok"`, and a `headline` object with string `gateStatus` and `settingsHash`; no other field of the headline is asserted, because the lab does not own its shape |
| `compare-tool.test.ts`, "answers not-built-yet ... while the engine has no engineStatisticsFor" (the first test of "compare with the real repository") | real engine, no export, `not-built-yet` | **not named by Requirement 41.12 and breaks all the same.** It becomes a test with `vi.doMock("@flatline/engine", () => ({}))` (the `fakeEngine` pattern of the same file), so the state `not-built-yet` is still tested, and its name loses "real repository". |

`scoreboard-tool.test.ts` already tests `not-built-yet` on a filtered repository without the file, so it needs no change. The filtered option `hideEngine` of `fixture-repo.ts` does not make `compare` answer `not-built-yet`, because the lab imports `@flatline/engine` from its own place in `node_modules` and not from the `repoRoot` that is passed to it. The mock above is the only way to test that state, and it needs no change in the lab.

### Process: the lab is used while writing each statistic (Requirement 44)

The tasks of this spec that write a Reference_Statistic or a detector piece that reads a Witness each carry the same steps, and the Task_Report is not complete without them:

1. Before writing a Reference_Statistic (Requirements 4 to 9, 38), call `window` and `target` of the lab for an Event of that statistic. For the earlier-week statistic, `window` for `iberia` and the zone `ES`, and `target` for `iberia`, read before `earlierWeekZones` is written.
2. Before writing a piece that reads a Witness, call `window` for at least one Event of that Witness.
3. After a Reference_Statistic is implemented and the table holds it, call `compare` for it and write the result down.
4. The report lists each call with its arguments and what it showed (for example "`compare` `iberia` `peakShare`: two comparisons, both pass, differences 0"), not only that it was made. If the lab is not available, the report says so and names the files that were read instead (Requirement 44.5).
5. Scratch scripts live in `.cache/` and are deleted after use (Requirement 46). The files `a.mjs` and `t1.mjs` at the repository root are removed by a task, and the lint test of `scripts/` fails on any `.mjs` file at the root, naming it.

## The settings file

`packages/engine/src/settings/detector-settings.json` holds every fixed number of the Detector, each tagged `derived`, `measured` or `assumption` (Requirement 35.1). The table below lists each one; "Removed" lists numbers that appeared in an earlier draft and have no place in the corrected model (see the `EngineState` cleanup above for why).

| Setting | Value | Kind | Provenance |
| --- | --- | --- | --- |
| `baselineWeeksMax` | 8 | assumption | "Baselines use at most 8 weeks of history; older weeks are assumed no longer representative of current conditions." |
| `baselineMinWeeks` | 2 | derived | The Hour_Of_Week_Baseline needs at least two values to compute a non-degenerate MAD; below that, `sameDayMinBins` governs instead (Requirement 11.4). |
| `sameDayMinBins` | 4 | assumption | "A Same_Day_Baseline needs at least 4 non-null bins, the smallest sample for which the MAD is the mean of two central deviations and not the minimum gap from the median (Decision 18)." Shared with `knownRhythmMinGaps`. |
| `fleetDriftHalfLifeWeeks` | 4 | assumption | "Half of a true change in a Family's fleet size is assumed to be reflected in the Fleet_Drift estimate within one month." |
| `gapRingSize` | 8 | assumption | "A heartbeat device's rhythm is summarised by its last 8 gaps between reports; this is assumed enough to track a slowly drifting cadence without over-weighting one recent gap." |
| `knownRhythmMinGaps` | 4 | assumption | "A heartbeat device needs at least 4 gaps in its ring before its rhythm is trusted; it is the same small-sample floor as `sameDayMinBins` (Decision 18)." |
| `silenceMargin` | 3 | assumption | "A heartbeat device is silent once it is overdue by three times its own usual reporting interval." (Decision 5, Requirement 25.4) |
| `cadenceFloor.sensor-community` | measured at build time | measured | `measuredFrom: ["fixtures/sensor-community/iberia/reports.json.gz"]`, `measuredBy: "scripts/measure-cadence.ts"` (Requirement 37.1, 37.3). Design-time value for reference only: ~146 s. |
| `cadenceFloor.wspr` | measured at build time | measured | `measuredFrom: ["fixtures/wspr/iberia/reports.json.gz"]`, `measuredBy: "scripts/measure-cadence.ts"`. Design-time value for reference only: ~120 s. |
| `levelProcessNoise` (`q`) | 0.5 | assumption | "The true level of a signal is assumed to move between two Bins by a random step of variance `q = 0.5` squared Baseline_Spread units (standard deviation 0.71 spread units), so half of the baseline variance of one Bin is a real change that carries forward and half is noise of that Bin." |
| `levelMeasurementNoise` (`r`) | `1 - √0.5 = 0.29289` | derived | Chosen so the steady-state innovation variance `S = P⁻ + r` equals 1, giving `z` the scale of one Baseline_Spread unit directly ("Piece 3: Evidence", 3c). |
| `innovationGate` (`g`) | 4 | assumption | "A normal innovation is assumed to exceed 4 standard deviations only about once in 15,800 Bins (`1 / (2 Q(4))`), so an innovation beyond that is treated as a possible outage rather than noise to learn from." |
| `levelDropScale` (`D`, Drop_Scale) | 10 | assumption | "The outage hypothesis for a level signal draws the size of the drop uniformly between 0 and 10 Baseline_Spread units; this shapes the likelihood and does not cap the Evidence, and is assumed wide enough to cover a national-scale drop without making ordinary noise look like a small outage." |
| `episodeQuietBins` | 3 | assumption | "An Episode whose P(outage) never reached one half is assumed to have ended once the Onset_Statistic has stayed below the Onset_Threshold for 3 Bins in a row, which is 15 minutes." |
| `fusionVarianceRule` | `(Σ wᵢ σᵢ)²` | assumption | "Inside a Block the variance of the fused dark share is the square of the weighted mean of the standard deviations, so that correlated Families are never counted as independent and the Block is never narrower than its best Family." |
| `binMinCoverage` | 0.8 | assumption | "A Bin made from several samples is used only when it holds at least 80 % of the samples a full Bin would hold." |
| `baselineSlot` (declared per Family in the registry) | 3600 s; 300 s for `radio` | assumption | "A Baseline compares a Bin with the same hour of the week, and only the radio receivers are assumed to change their normal behaviour inside the hour, at the top of each hour, so only they use a 5-minute slot." |
| `blockThreshold` | `ln(1 / blockErrorRate) = ln 20 = 2.9957` | derived | `ln(1 ÷ blockErrorRate)` with `blockErrorRate = 0.05` (Requirement 21.13). |
| `transitionIn`, `transitionOut` | `1 / 105,192`, `1 / 72` per Bin | derived | `outagesPerZoneYear ÷ bins per year` and `1 ÷ (expectedOutageHours × 12)` (Requirement 18.10). |
| `sprtUpper`, `sprtLower` | `ln 99 = 4.595`, `-ln 99` | derived | Wald's thresholds `ln((1 - β) ÷ α)` and `ln(β ÷ (1 - α))` from `sprtAlpha` and `sprtBeta`. |
| `darkShareWindowBins` (`M`) | 5 | assumption | "The dark share of a Family looks at the last 5 Bins; this is the largest window for which a full-outage step takes the mean above one half within three Bins for every `n` (`M < 6`), taken as the working value." |
| `lateWindowBins` (`L`) | 12 | assumption | "An Observation arriving more than one hour (12 Bins) after its Bin is assumed late enough to be refused rather than replayed." |
| `falseAlarmTarget` | 1 per 10,000 Control_Zone hours | assumption | Requirement 25.2's stated initial value, an assumption because no measurement determines how many false alarms are tolerable; it is a stated product target. |
| `onsetThreshold` | `ln(120,000) = 11.695247021764184` | derived | `ln(bins per day × zones ÷ false alarms allowed per day)`, with the zone count cancelling (Requirement 17.3, "Piece 6"); formula: `ln(288 × 10,000 / 24)`. |
| `onsetCalibrationFactor` | measured at validation time | measured | `measuredFrom`: the earlier-week fixtures of weeks 2 and 3 only (`fixtures/ripe-atlas/<event>/connections.minus2w.json.gz`, `...minus3w...`, the probe files of the same weeks, and the IODA `controls.minus2w.json` and `controls.minus3w.json`), `measuredBy: "scripts/validate"`. `max(1, thr_empirical / thr)` over upward crossings in those windows (Requirement 17.4, Decision 45; "Piece 6"). |
| `blockErrorRate` | 0.05 | assumption | "A Block is accepted as supporting `confirmed` when the chance of it standing above its threshold by noise alone is assumed to be at most 1 in 20." |
| `onsetThresholdCalibrationWindows` | measured at validation time | measured | The list of Control_Zone and Earlier_Week_Control windows used to compute `onsetCalibrationFactor`, written alongside it (Requirement 17.4). |
| `outagesPerZoneYear` | 1 | assumption | "A zone is assumed to have, on average, one electrical outage large enough to be a reference Event per year." (Requirement 18.10) |
| `expectedOutageHours` | 6 | assumption | "An outage, once it starts, is assumed to last 6 hours on average." (Requirement 18.10) |
| `intervalLowerQuantile` | 0.05 | assumption | "A Dark_Share_Interval is assumed to need a 90 % coverage level, from the 5th percentile..." (Requirement 15.7, Decision 4) |
| `intervalUpperQuantile` | 0.95 | assumption | "...to the 95th percentile." |
| `incompleteBetaTolerance` | `1e-15` | assumption | A numerical-method stopping tolerance, not a statistical claim: "the continued fraction for the incomplete beta function is assumed converged once a step changes the value by less than `1e-15`." |
| `incompleteBetaMaxIterations` | 10,000 | assumption | "The continued fraction is assumed never to need more than 10,000 terms; exceeding this is treated as a non-finite result and reported as an error, not silently truncated." |
| `routesIntactThreshold` | 0.90 | assumption | "Routes count as intact when at least 90 % of the prefixes are still announced at the minimum of the window; the value was chosen after the fifteen routing ratios of the reference set (0.895 to 0.997) were seen, is kept for that reason and not re-derived, and `docs/METHOD.md` says so (Decision 27, Requirement 29.9)." |
| `attributionJeffreysPrior` | 0.5 / 0.5 | derived | The Jeffreys prior for a Bernoulli rate with no data, used for both sides of the routes ratio and for any side with no reference case (Decision 13, 27). |
| `sprtAlpha`, `sprtBeta` | 0.01, 0.01 | assumption | "The Attribution test is assumed to tolerate a false-positive and a false-negative rate of 1 % each, since the reference set has no internet-only Event to measure an empirical error rate against." (Requirement 19 design, "Piece 8") |
| `disagreementThreshold` | 0.25 | assumption | "Two Families are shown as disagreeing when their dark-share means differ by more than 0.25; the value is not measured from any fixture (Decision 46, Requirement 32)." |

### Assumptions, listed together (Requirement 35.5)

`fusionVarianceRule` `(Σ wᵢ σᵢ)²`, `darkShareWindowBins` (`M = 5`), `levelProcessNoise` (`q = 0.5`), `innovationGate` (4), `levelDropScale` (`D = 10`), `lateWindowBins` (`L = 12`), `fleetDriftHalfLifeWeeks` (4), `episodeQuietBins` (3), `disagreementThreshold` (0.25), `outagesPerZoneYear` (1), `expectedOutageHours` (6), `blockErrorRate` (0.05), `routesIntactThreshold` (0.90, chosen after the fifteen ratios were seen), `sprtAlpha` and `sprtBeta` (0.01 each), `silenceMargin` (3), `knownRhythmMinGaps` (4), `sameDayMinBins` (4), `baselineSlot` (3600 s, 300 s for `radio`), and, of the settings that were assumptions already, `baselineWeeksMax`, `gapRingSize`, `binMinCoverage`, `falseAlarmTarget`, `intervalLowerQuantile`, `intervalUpperQuantile`, `incompleteBetaTolerance` and `incompleteBetaMaxIterations`. Each has its one-sentence meaning in the table above, repeated verbatim in `docs/METHOD.md` (Requirement 29.10).

**Measured:** `cadenceFloor.sensor-community`, `cadenceFloor.wspr`, `onsetCalibrationFactor` and `onsetThresholdCalibrationWindows` (weeks 2 and 3 only). **Derived:** `onsetThreshold`, `blockThreshold`, `transitionIn` and `transitionOut`, `sprtUpper` and `sprtLower`, `baselineMinWeeks`, `levelMeasurementNoise`, `attributionJeffreysPrior`. `gateRelearnBins` is not a setting (piece 3c): the re-lock Bin follows from `q`, `g` and the size of the shift.

### Removed settings

`cusumDrift`, `detectionThreshold`, a forgetting factor for the dark share (e.g. `darkShareDecay`), `hmmOutageWeight`, `hmmRecoveringWeight`, `fusionCovarianceIntersectionWeight`, `fusionProcessNoiseBump`, the two synthetic level-drop parameters `levelDropMean`/`levelDropSpread` from the first design, `levelMaxDrop` (renamed `levelDropScale`, Decision 36, and `settings.test.ts` fails when that name appears, Requirement 25.17), and `gateRelearnBins` (redundant, piece 3c). None of these has a row above, a Setting_Kind, or a reference anywhere in `packages/engine`; `settings.test.ts` asserts the settings file's key set is exactly the rows above, so re-adding one of these by accident fails the build.

### Settings hash reaching the Scoreboard

`settings/settings-hash.ts` canonicalises the settings JSON (keys sorted recursively, numbers formatted with a fixed `toString` representation, no whitespace) and hashes the canonical string with FNV-1a 32-bit, written as an 8-character lowercase hex string. `scripts/validate` computes this hash once per run and writes it into both `validation/scoreboard.json` (field `settingsHash`) and the header of `validation/SCOREBOARD.md`. `settings.test.ts` recomputes the hash from the committed `detector-settings.json` and asserts it equals a literal hash committed in the test file (Requirement 25.10, 25.12); when a setting changes, that literal becomes stale and the test fails until both the literal and `validation/scoreboard.json` are regenerated together, which is the mechanism that makes Requirement 25.12's "the Validator test SHALL fail until `validation/scoreboard.json` records the hash of the committed settings" concrete: the test fails on the stale literal, and regenerating the Scoreboard is what updates the committed literal that makes it pass again.

## Scoreboard design

### `validation/scoreboard.json` shape

```ts
interface Scoreboard {
  readonly generatedBy: { readonly script: string; readonly inputs: readonly string[]; readonly generatedAt: string };
  readonly settingsHash: string;
  readonly result: "pass" | "fail" | "partial";
  readonly headline: Headline;                         // read first; the lab's scoreboard tool returns it as it is
  readonly referenceGate: {
    readonly earlierWeeks: readonly ComparisonResult[]; // Requirement 38.8, 10.13: counts, window starts, lists, ratios
    readonly events: readonly { readonly event: string; readonly comparisons: readonly ComparisonResult[] }[];
    readonly iberiaWitnesses: readonly ComparisonResult[];
    readonly otherWitnessesNote: string; // "iberia2025OtherWitnesses: hand measurements, different bins, not compared"
  };
  readonly detection: {
    readonly bySetting: "default" | "settingsTable";
    readonly rows: readonly DetectionRow[];           // split by Baseline_Kind within each row
    readonly ablation: readonly AblationRow[];
    readonly withoutIodaRipestat: readonly DetectionRow[];
    readonly settingsTableRows: readonly SettingsTableDetectionRow[]; // Requirement 7.4 table, delay "not defined"
    readonly disagreements: readonly { readonly event: string; readonly families: readonly [string, string]; readonly a: number; readonly b: number }[];
  };
  readonly controls: ControlAccounting;               // see "Control accounting and false alarms"
  readonly windows: WindowLists;                      // see "Calibration and measurement windows"
  readonly gridWitnessEvents: readonly string[];      // Event ids with a grid fixture found by name (Requirement 45.4)
  readonly engineStatisticsTable: { readonly path: string; readonly entries: number; readonly bytes: number };
  readonly blockMap: Readonly<Record<string, { readonly block: string; readonly detects: boolean; readonly feedsAttribution: boolean }>>;
  readonly benchmark: { readonly medianMs: number; readonly label: "Node CPU proxy for the Cloudflare Worker budget, not a Worker measurement"; readonly pass: boolean };
  readonly creditLines: readonly string[];
}
interface ComparisonResult {
  readonly path: string; readonly expected: unknown; readonly computed: unknown;
  readonly status: "pass" | "fail" | "not_run" | "adapter_error"; readonly tolerance: "exact" | "ratio_0.02";
}
interface DetectionRow {
  readonly event: string; readonly watchDetected: boolean; readonly confirmedDetected: boolean;
  readonly delaySecondsToWatch: number | "not defined"; readonly delaySecondsToConfirmed: number | "not defined";
  readonly onsetUsed: "verified" | "assumed"; readonly kind: "electrical" | "internet_disruption" | "undetermined";
  readonly firstNonUndeterminedAtUtc: string | "undetermined throughout";
  readonly baselineKindBreakdown: Readonly<Record<string, "hour_of_week" | "same_day">>; // per Family
  readonly attributionCalibration: "calibrated" | "uncalibrated";
}
interface AblationRow {
  readonly pieceRemoved: string; readonly neutralVersion: string;
  readonly figures: Readonly<Record<string, number | "no change">>;
}
interface SettingsTableDetectionRow {
  readonly minShare: number; readonly minProbes: number; readonly minOperators: number;
  readonly eventsDetected: number; readonly eventsTotal: number;
  readonly falseAlarmsPer1000ZoneHours: number; readonly zoneHoursBehind: number;
  readonly upperBoundNote: string | null; // "2.996 / N per 1,000 zone-hours" (exact 95 % Poisson limit) when no false alarm was seen
  readonly boundedNotVerified: boolean;   // true when zoneHoursBehind < 10,000
  readonly delay: "not defined";
}
```

### `headline` (Requirement 40.9 to 40.13)

The few figures a reader sees first, and the object that the `scoreboard` tool of `mcp/outage-lab` returns as it is. The tool names no field of it, so the shape belongs to this spec. Every number is a Fact with its unit and certainty; the status and the hash are strings; a median that does not exist is the string `"not defined"`, never 0.

```ts
type ScoreboardFact = {                       // a Fact with ISO 8601 times, since the file is output (tech.md: ISO in output)
  readonly value: number; readonly unit: Unit; readonly sourceId: readonly string[];
  readonly observedAt: string;                // end of the last window the figure covers
  readonly retrievedAt: string;               // generatedBy.generatedAt, read once in main.ts and passed in
  readonly certainty: "measured" | "inferred"; // counts of zone-hours and alarms of controls: measured; detector outputs: inferred
};
interface RateFigure {
  readonly rate: ScoreboardFact;              // unit "alarms per 1,000 zone-hours"; the estimate alarms / N × 1000 when alarms > 0; when alarms = 0 the exact 95 % limit 2.996 / N × 1000, never 0
  readonly upperLimit95: ScoreboardFact;      // always present: the exact one-sided 95 % Poisson limit for the alarms seen (2.996 for 0, 4.744 for 1, 6.296 for 2), over N, per 1,000 (Requirement 26.7)
  readonly alarms: ScoreboardFact;            // unit "count"
  readonly zoneHours: ScoreboardFact;         // N, unit "zone-hours"
  readonly isUpperBound: boolean;             // true when alarms = 0: the figure is the 95 % bound, not an estimate
  readonly boundedNotVerified: boolean;       // true when N < 10,000 (Requirement 26.9)
}
interface Headline {
  readonly gateStatus: "pass" | "fail" | "partial";      // same value as Scoreboard.result
  readonly settingsHash: string;                          // same value as Scoreboard.settingsHash
  readonly eventsTotal: ScoreboardFact;                   // 13
  readonly eventsDetectedAtWatch: ScoreboardFact;         // Events with watch or more in an Affected_Zone inside the Event_Window
  readonly eventsDetectedAtConfirmed: ScoreboardFact;
  readonly falseAlarmsWatch: RateFigure | "not run";      // Measurement_Windows only
  readonly falseAlarmsConfirmed: RateFigure | "not run";
  readonly falseAlarmsConfirmedTwoOrMoreBlocks: RateFigure | "not run";  // denominator: zone-hours with two or more Blocks
  readonly falseBlackoutAlarms: ScoreboardFact;           // confirmed of kind electrical in a control Zone
  readonly medianDelaySecondsToWatch: ScoreboardFact | "not defined";    // unit "seconds", negative kept
  readonly medianDelaySecondsToConfirmed: ScoreboardFact | "not defined";
  readonly controlZoneHours: ScoreboardFact;              // Measurement_Windows only
  readonly controlZoneHoursTwoOrMoreBlocks: ScoreboardFact;
  readonly eventsWithGridWitness: ScoreboardFact;         // unit "events"
  readonly calibration: {                                 // Requirement 26.26, 26.27, 26.29; "not run" when the calibration did not run
    readonly factor: ScoreboardFact; readonly zoneHours: ScoreboardFact;  // the zone-hours it rests on
    readonly crossings: ScoreboardFact; readonly crossingBudget: ScoreboardFact;
    readonly baselineKinds: readonly string[]; readonly baselineSentence: string;  // built from the Baseline_Kind counts, never a fixed text
    readonly saturated: boolean;                          // the level that fixed the factor equals the highest the statistic can reach
  } | "not run";
  readonly falseAlarmTarget: {                            // Requirement 26.28
    readonly verdict: "meets" | "does not meet" | "bounded but not verified" | "not run";
    readonly zoneHoursPerAlarm: number; readonly targetPer1000: number;
    readonly alarms: number; readonly zoneHours: number;
    readonly estimatePer1000: number | null; readonly upperLimitPer1000: number | null;
    readonly statement: string;                           // "does not meet" when estimate > target; "meets" when upper limit <= target; else "bounded but not verified"
  } | "not run";
}
export function buildHeadline(body: ScoreboardBody, generatedAt: string): Headline;   // pure; the only writer of the object
```

`buildHeadline` takes `ScoreboardBody`, which is `Omit<Scoreboard, "headline">` built from this run, so the headline cannot hold a figure that the body does not (Requirement 40.13, Property 35). The median of an even number of delays is the mean of the two central ones, as in `reference/METHOD.md`. `"not run"` is written for a rate when its denominator is zero because a file is absent (no `controls*.json` gives zero zone-hours with two Blocks). `SCOREBOARD.md` prints the same fields as plain text, with the words "bounded but not verified" next to a rate with `boundedNotVerified`.

### Calibration and measurement windows (Requirement 47)

```ts
interface WindowRow {
  readonly event: string;
  readonly week: 0 | 1 | 2 | 3;               // 0 is the Event window, K the same hours K weeks earlier
  readonly zones: number;
  readonly zoneHours: number;                 // zones × 8
}
interface WindowLists { readonly calibration: readonly WindowRow[]; readonly measurement: readonly WindowRow[] }
export function windowGroup(week: 0 | 1 | 2 | 3): "calibration" | "measurement";   // 2, 3 -> calibration; 0, 1 -> measurement
```

`windowGroup` is a pure function of the week and is the only place that assigns a window, so a window cannot be in both lists. The Validator test of Requirement 47.5 builds the two lists from every `(event, week)` pair and fails on any pair that appears in both or in neither.

| Group | Windows | Zones (sets) | Zone-hours |
| --- | --- | --- | --- |
| Calibration | weeks 2 and 3 of every Event | every Earlier_Week_Control_Zone | 8,336 + 8,320 = 16,656 |
| Measurement | the Event window | the R7 Control_Zones (not the Affected_Zones, which are the detection targets) | 8,264 |
| Measurement | week 1 of every Event | every Earlier_Week_Control_Zone, the Affected_Zones of the Event included and counted | 8,328 |

The measurement total is 16,592 zone-hours. The Affected_Zones in week 1 count in it and are also reported on their own line (`inAffectedZones`), as `reference/earlier-weeks.json` reports `ofWhichInAffectedCountries` (Requirement 47.6). Calibration windows carry no false-alarm figure: they fixed the factor, so a rate read on them would be fitted to itself. The `SCOREBOARD.md` section 10 prints both lists, the factor, and the number of upward crossings that fixed it. The sentence on resolution is built from computed figures: with the target of `falseAlarmTarget` per Control_Zone hour, the calibration windows are expected to hold `zoneHours × target` crossings (1.67 here), so the factor rests on at most about one crossing, is coarse, and is never below 1. If a calibration file cannot be read, the calibrated figures are `"not run"`, the file is named, and no factor is substituted (Requirement 47.7).

**Statements written from the figures of the run (Requirements 26.26 to 26.29).** Beside the factor the section prints the zone-hours it rests on, the crossings that fixed it and the Baseline_Kind counts of the calibration windows. The sentence on baselines is `baselineStatement(calibrationKinds, measurementKinds)`: "Calibration and measurement both used the same-day baseline." when the two sets are the same single kind, and "Calibration used the X baseline; measurement used the Y baseline." when they differ. The saturation facts are the level that fixed the factor, the highest level the statistic can reach in those windows (the most Blocks with data in one window times `onsetCap` of the uncalibrated settings), their equality, the highest level reached, and the crossings of the calibrated threshold by the committed detector in the same windows against the budget `floor(zoneHours / falseAlarmTarget)`. `falseAlarmVerdict` compares the measured `confirmed` rate with `1000 / falseAlarmTarget` per 1,000: estimate above it gives "does not meet", upper limit at or below it "meets", otherwise "bounded but not verified". No setting is read back or changed by any of this.

### Control accounting and false alarms (Requirements 26.6 to 26.10, 40)

A control Zone-window is one zone over one 8-hour window and is worth 8 Control_Zone hours. For each Zone-window the Validator records which Blocks had data (a Block has data when at least one of its Detecting_Families gives Evidence in at least one Bin of the window, Requirement 40.1), and whether a grid witness exists (an Evidence_Signal of the grid Family, or a frequency series that serves the Zone, has a value in at least one Bin, Requirement 40.2).

```ts
interface ZoneHourStrata {                     // all figures are zone-hours; each is a ScoreboardFact of unit "zone-hours"
  readonly total: ScoreboardFact;
  readonly byBlocksWithData: { readonly zero: ScoreboardFact; readonly one: ScoreboardFact; readonly two: ScoreboardFact; readonly threeOrMore: ScoreboardFact };
  readonly withGridWitness: ScoreboardFact;    // counted separately, not a stratum of the four above
}
interface ConfirmedInControl {
  readonly event: string; readonly week: 0 | 1 | 2 | 3; readonly country: string;
  readonly affectedInEvent: boolean;           // the country is an Affected_Zone of that Event
  readonly group: "calibration" | "measurement";
  readonly kind: Kind;                         // the kind at the first confirmed Bin (Requirement 26.5)
  readonly blocks: readonly BlockId[];         // the Blocks above the block threshold at that Bin
  readonly firstConfirmedAtUtc: string;
}
interface ControlAccounting {
  readonly eventWindowControls: ZoneHourStrata;          // R7 Control_Zones, measurement
  readonly earlierWeekControls: { readonly week1: ZoneHourStrata; readonly weeks2and3: ZoneHourStrata };  // the second one is calibration
  readonly measurement: ZoneHourStrata;                  // eventWindowControls + week1, the denominators below
  readonly falseAlarms: {
    readonly watch: RateFigure | "not run";
    readonly confirmed: RateFigure | "not run";
    readonly confirmedTwoOrMoreBlocks: RateFigure | "not run";
    readonly confirmedByKind: Readonly<Record<Kind, RateFigure | "not run">>;
    readonly falseBlackoutAlarms: ScoreboardFact;        // confirmed of kind electrical, = confirmedByKind.electrical.alarms.value
    readonly inAffectedZones: { readonly watch: ScoreboardFact; readonly confirmed: ScoreboardFact };  // included in the totals above
  };
  readonly confirmedList: readonly ConfirmedInControl[];  // every confirmed in a control Zone, both groups
  readonly confirmedListNote: string;                     // the fixed sentence of Requirement 40.8
  readonly witnessesPresent: { readonly iodaControls: boolean };   // false: controls hold the atlas Block only, and the text says so
}
```

- **What counts as an alarm.** One Episode that reaches the Level inside a measurement Zone-window counts once for that Level. A `confirmed` Episode also counts as a `watch` Episode, because it opened at a `watch`. The kind of a `confirmed` is the kind at its first `confirmed` Bin.
- **False blackout alarm** (Requirement 40.5): a `confirmed` of kind `electrical` in a control Zone or an Earlier_Week_Control_Zone of the measurement group. Because this stratum is small, its figure is usually the exact 95 % limit `2.996 / N` (the rounded `3 / N`), with "bounded but not verified" while `N < 10,000`.
- **Why the second `confirmed` figure.** A Zone-window with fewer than two Blocks cannot reach `confirmed`, so the first rate is diluted by zone-hours that could never produce one. The rate with two or more Blocks as its denominator is the honest one, and both are shown (Requirement 40.4). When `controls*.json` is absent the atlas Block is the only one, the denominator of the second figure is zero, the figure is `"not run"`, and the section starts with a sentence that says the controls could not raise `confirmed`.
- **The list of `confirmed`.** Each entry carries its Event, week, country, whether the country is an Affected_Zone of that Event, kind and Blocks. The fixed sentence under it says that nobody looked up what happened in those weeks and that an entry may be a real disruption (Requirement 40.8). An entry is therefore a candidate to check by hand, and the false-alarm figures are an upper reading of the true false-alarm rate.
- **Words.** "Power outage" and "blackout" appear in this section only for the kind `electrical`; everything else is called a disruption, with "internet" or "cause undetermined" (Requirement 26.21).

### `validation/SCOREBOARD.md` sections, in order

1. **Header.** Generated-by line naming the script and every input file read (Requirement 10.9: `validation/SCOREBOARD.md` and `scoreboard.json` both start with this), the `settingsHash`, the overall result (`pass`/`fail`/`partial`). Directly below it comes the headline in plain text, the same figures as the `headline` object, each with its unit and its certainty label (Requirement 40.12).
2. **Acceptance gate.** Per-Event table of comparisons, `pass`/`fail`/`not_run`/`adapter_error` counts; the `iberia2025OtherWitnesses` note stated verbatim (Requirement 10.5); any mismatch listed with its path, expected and computed value (Requirement 10.6).
3. **Detection, default settings.** `DetectionRow` table, with the delay to `watch` and to `confirmed` from the Verified_Onset (Czechia noted as using the Assumed_Onset instead, Requirement 26.4), the kind and the minute it was first decided or "undetermined throughout" (Requirement 26.5), split by Baseline_Kind per Family (Requirement 11.13, 26.18).
4. **False alarms.** The control accounting of "Control accounting and false alarms" below, in this order: the sentence on what the controls could detect; the Control_Zone hours by number of independent Blocks with data and those with a grid witness; false alarms by Level and by kind per 1,000 Control_Zone hours with the hours behind each figure; the exact 95 % Poisson limit (`2.996 / N`) where nothing was seen; "bounded but not verified" where `N < 10,000`; the false blackout alarms; the list of every `confirmed` in a control Zone with the sentence that nobody looked up what happened in those weeks; and the note on the resolution of the calibration (Requirements 26.6 to 26.9, 40.1 to 40.8).
5. **Without IODA and RIPEstat.** The same `DetectionRow` table and false-alarm figures, recomputed with those two sources removed from the input (Requirement 26.11), to show the engine still answers without them (data-truth.md rule 6).
6. **Ablation.** One row per piece of the nine (plus Levels), each naming its neutral version (`cusum` piece: Evidence replaced by 0 for every Bin; `hidden-markov` piece: `E` replaced by 0 every Bin, equivalent to reporting the resting probability; `family-dark-share` piece: the window replaced by the Jeffreys prior alone, i.e. `M = 0`; `fused-dark-share` piece: each Block reported individually with no cross-Block combination; `level-evidence`: the gate disabled, i.e. `g = ∞`; `baseline`: `p0`/median/spread replaced by a fixed global constant, which the design elsewhere forbids in production but is exactly the point of this one ablation row; `attribution`: every weight set to 0, forcing `undetermined` always; `late-data`: the replay disabled, Bins scored once at arrival time only), with the same detection and false-alarm figures as rows 3–5, and a row marked `"no change"` where removing the piece changes no figure to the precision the Scoreboard reports (Requirement 26.12, 26.13).
7. **Settings table.** The eight rows of Requirement 7.4 (`minShare` × `(minProbes, minOperators)`), each with events detected out of events, false alarms per 1,000 Control_Zone hours and the Control_Zone hours behind them (with the same exact limit and "bounded but not verified" rules as row 4), and delay reported literally as `"not defined"` with the note that this table has no onset time (Requirement 17's Decision 17, Requirement 26.22, 26.23).
8. **Heartbeat comparison on Iberia.** `reference/METHOD.md`'s `silentShare` beside the Detector's own silent count, with the Silence_Margin used (Requirement 26.20, "Reference statistics in the engine" above).
9. **Disagreements.** Any pair of Detecting_Families whose Family_Dark_Share differed by more than `disagreementThreshold` on a reference Event, listed with both figures (Requirement 32.3).
10. **Calibration and measurement windows.** The list of Calibration_Windows and the list of Measurement_Windows, each row with Event, week and zone-hours, the calibration factor with the number of upward crossings that fixed it, and the earlier-week reference comparison of Requirement 38 with any `"not run"` file named (Requirements 26.14, 31.5, 31.6, 38.8, 47.3, 47.4).
11. **Block map and settings.** The declared Block/detects/feeds-attribution table (Requirement 21.12), and a link to the settings hash already stated in the header.
12. **Credit lines.** Every contributing source's credit line, exactly as `docs/SOURCES.md` gives it (data-truth.md rule 1).

Every figure in sections 2–11 is written by `scoreboard.ts` from a value the Validator computed in this run; no number is typed into either file by a human (Requirement 33.1), and `docs/METHOD.md` cites these sections by file and field rather than repeating a figure as prose (Requirement 33.2). `scoreboard.json` never records an interval for `P_Outage` (Requirement 26.19) and never writes a payload or time series copied from IODA or RIPEstat, only figures the engine computed from them (Requirement 10.11, data-truth.md rule 2).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Each property below corresponds to one acceptance criterion of Requirement 27 (the properties already enumerated in `requirements.md`) plus the properties implied by Decisions 22, 23, 24, 25, 26 and 28 that Requirement 27 references but does not fully restate as its own numbered criteria.Properties 30 to 33 are the new criteria of Requirement 27 (the frozen filter, the two-sided frequency Evidence, the Evidence_Signal rule and the Drop_Scale). Properties 34 and 35 come from Requirements 38 and 40 and have no criterion of Requirement 27. No property states that scaling `n` and `k` together leaves P(outage) unchanged or never lowers it (Decisions 22 and 34 withdrew it), and none states a cap on the Evidence from `levelDropScale` (Decision 36). Property 14 does not exist: criterion 27.14 is a set of worked examples, given after Property 35.

### Property 1: Probability bounds

*For all* valid inputs, `P_Outage` lies within 0 to 1 inclusive, and the Fused_Dark_Share and every Family_Dark_Share lie within 0 to 1, with each Dark_Share_Interval inside 0 to 1 and containing its own estimate.

**Validates: Requirements 27.1**
Strategy: fast-check `fc.record` generators for arbitrary Witness_Descriptors, Observations and Bins; run `updateZone`; assert the four bounds and the interval-contains-estimate check on every Family_Dark_Share and the Fused_Dark_Share in the result. Piece: 4, 7, 9.

### Property 2: Evidence and P(outage) rise with more silence

*For all* valid `n` and `p0`, raising the number of silent devices `k` with everything else equal does not lower the device Evidence, and does not lower `P_Outage`.

**Validates: Requirements 27.2**
Strategy: generate `n`, `p0` in `(0,1)`, and two values `k1 < k2 <= n`; compute `deviceEvidence(n, k1, p0)` and `deviceEvidence(n, k2, p0)` directly (no need to run the whole zone update for the Evidence half); separately, fix a one-Family Zone and compare `P_Outage` after a Bin with `k1` against one with `k2`. Piece: 3a, 7.

### Property 3: Order independence

*For all* valid inputs, permuting the order of the Witness_Descriptors and permuting the order of the events (down events, reports) inside one Bin gives an equal result.

**Validates: Requirements 27.3**
Strategy: generate an input, shuffle the descriptor array and the per-Bin event arrays with `fc.shuffledSubarray`-style permutation, run `updateZone` on both orderings, assert deep equality of the `ZoneResult` and the new `EngineState`. Piece: all (orchestration, `zone-update.ts`).

### Property 4: Determinism

*For all* valid inputs, replaying the same input against the same prior state gives an output equal bit for bit.

**Validates: Requirements 27.4**
Strategy: generate an input and a prior state, call `updateZone` twice, assert `Object.is`-level equality field by field (no `NaN`-sensitive comparison needed since non-finite inputs are rejected before reaching here). Piece: all.

### Property 5: A normal witness never raises the level

*For all* valid inputs at a given Level, adding one more Witness that reports strictly normal behaviour (zero silent devices at the Family's own `p0`, or a level value equal to its own Baseline median) does not raise the Level.

**Validates: Requirements 27.5**
Strategy: generate a Zone at a computed Level, then add one synthetic normal-behaving Device_Family or Level_Family and recompute; assert the new Level is not higher in the `none < watch < confirmed` order. Piece: 3, 6, 7, 9, Levels.

### Property 6: Stale or unreachable contributes zero

*For all* valid inputs, a Family marked stale or reported unreachable contributes zero Evidence.

**Validates: Requirements 27.6**
Strategy: generate a Family's Observation, run once with it fresh and once with its last Observation older than `maxAgeSeconds` (stale) or flagged unreachable; assert that Family's Evidence, CUSUM contribution and dark-share contribution for that Bin are 0 and it is listed accordingly in `witnesses.stale`/`witnesses.unreachable`. Piece: 3, 12 (witness classification).

### Property 7: Zero-silence Evidence formula

*For all* valid `n` and `p0` in the open interval `(0, 1)`, the device Evidence of 0 silent devices equals `-ln(n + 1)`.

**Validates: Requirements 27.7, 13.16**
Strategy: generate `n` as a positive integer and `p0` in `(0,1)`, call `deviceEvidence(n, 0, p0)`, assert it equals `-Math.log(n + 1)` within a tight numeric tolerance (`1e-9`, since this is an exact algebraic identity, not an approximation). Piece: 3a.

### Property 8: Fused dark share lies within the range of its Families

*For all* valid inputs, a Zone with exactly one Family has a Fused_Dark_Share equal to that Family's own estimate, and a Zone with several Families has a Fused_Dark_Share between the smallest and the largest Family mean.

**Validates: Requirements 27.8, 20.8, 20.9**
Strategy: generate 1 to 6 Family_Dark_Share `(mean, variance)` pairs across 1 to 3 Blocks, call `fuseDarkShare`, assert the one-Family case returns that Family's figures exactly and the multi-Family case returns a mean within `[min(means), max(means)]`. Piece: 9.

### Property 9: Fusion variance bounds

*For all* valid inputs, adding a Family from an independent Block does not raise the Fused_Dark_Share's variance, and adding a Family inside a Block does not lower that Block's combined variance below the smallest variance of the Block's own Families.

**Validates: Requirements 27.9, 20.4**
Strategy: generate a base set of Family_Dark_Share figures, compute the fused variance, add one more Family either in a new Block (assert variance does not increase) or in an existing Block (assert the within-Block combined variance stays `>= min` of that Block's Family variances, using the `(Σ wᵢσᵢ)²` form, not inverse-variance pooling — see "Piece 9" for why the two forms differ on this exact check). Piece: 9.

### Property 10: Three-device dark share is never certain

*For all* valid inputs, the Family_Dark_Share mean of a Family with three devices expected is neither exactly 0 nor exactly 1.

**Validates: Requirements 27.10, 15.5**
Strategy: generate any sequence of `k` of 3 observations (`k` in `{0,1,2,3}`) over 1 to 100 Bins, assert the resulting mean is strictly inside `(0, 1)` at every Bin. Piece: 4.

### Property 11: Late delivery matches on-time delivery

*For all* valid inputs, an Observation delivered late inside the Late_Window gives the same final state as the same Observation delivered on time.

**Validates: Requirements 27.11, 16.4**
Strategy: generate a sequence of Observations across several Bins within `L`, run once in data order ("on time") and once with one Observation's delivery moved later but still inside the window, assert the final `EngineState` (after the window has caught up) is deep-equal. Piece: 5.

### Property 12: Non-attributing silence leaves Attribution unchanged

*For all* valid inputs, the silence of any Family declared with `feedsAttribution = false` leaves the Attribution statistic unchanged.

**Validates: Requirements 27.12, 19.5**
Strategy: generate a Zone with a mix of Attribution_Families and Internet_Dependent_Families, compute the Attribution statistic, then vary only the Internet_Dependent_Families' Observations (including to total silence) and assert the statistic is unchanged. Piece: 8.

### Property 13: Missing level values match a shortened series

*For all* valid level series, a series with one null value gives the same Evidence trajectory as the same series with that Bin's point removed and the time axis otherwise kept.

**Validates: Requirements 27.13, 14.5**
Strategy: generate a level series, insert a null at a random position, run the Kalman filter/Evidence step across it, and separately run the filter on the series with that index deleted; assert equal `x`, `P` and Evidence at every surviving Bin (the predict-only step advances `P` by `q` exactly as removing the Bin and letting the next real step predict twice would). Piece: 3c. This is an example/edge-case style check in addition to being stated as a property, since "one null" is a representative instance rather than a parametrised family — `fc` still varies the series and the null's position across 100+ cases.

### Property 15: Non-detecting Families leave detection outputs unchanged

*For all* valid inputs, a change in the Observations of a Family declared with `detects = false` leaves `P_Outage`, the Fused_Dark_Share and the Level unchanged.

**Validates: Requirements 27.15, 12.10**
Strategy: generate a Zone with at least one `detects: true` Family and one `detects: false` Family (`routing` or `grid-frequency` in the reference registry), vary only the non-detecting Family's Observations, assert `pOutage`, `fusedDarkShare` and `level` are unchanged (the non-detecting Family may still change the Attribution and the witness list, which this property does not constrain). Piece: 3, 6, 7, 9, Levels.

### Property 16: The word "blackout" implies electrical kind

*For all* valid inputs, a result whose `kindLabel` contains "power outage" or "blackout" has `kind === "electrical"`.

**Validates: Requirements 27.16, 21.8**
Strategy: generate arbitrary `(level, kind)` pairs across the three Kind values and the Level values, call `kindLabel`, assert the converse holds — this is checkable from the pure label function alone, with no detector state needed, which is why it is listed as "checkable by construction" under "Levels" above; the property test exists anyway so a future refactor of `kindLabel` cannot silently reintroduce the leak. Piece: Levels.

### Property 17: Devices with fewer than four gaps are excluded

*For all* valid inputs, a heartbeat device with fewer than `knownRhythmMinGaps` (4) gaps in its Gap_Ring is excluded from both `n` and `k`.

**Validates: Requirements 27.17, 13.7**
Strategy: generate a population of heartbeat devices with 0 to 3 gaps each, mixed with some at 4+, run the heartbeat evidence step, assert `n` counts only the 4+ devices regardless of whether the 0–3 group is silent or not. Piece: 3b.

### Property 18: Magnitude interval contains the estimate

*For all* valid inputs, the Magnitude interval contains the Magnitude estimate whenever both bounds exist.

**Validates: Requirements 27.18, 22.2**
Strategy: generate a population, a duration and a Dark_Share_Interval that contains its own mean (guaranteed by Property 1's generator), compute Magnitude and its interval via the monotone `log10` map, assert `lower <= magnitude <= upper` when `lower` is not "unbounded". Piece: Magnitude.

### Property 19: One-Family Onset_Statistic equals that Family's CUSUM

*For all* valid inputs, a Zone with exactly one Detecting_Family has an Onset_Statistic equal to that Family's own CUSUM at every Bin.

**Validates: Requirements 27.19, 17.2**
Strategy: generate a one-Family, one-Block Zone and an Evidence sequence, run the CUSUM and the Onset_Statistic in parallel, assert equality at every Bin (not only at the crossing Bin — see the "part 2" hand example, which notes the identity is structural, from `blockWeights` collapsing to weight 1). Piece: 6.

### Property 20: Constant evidence grows the CUSUM linearly until the cap

*For all* valid positive Evidence values `e`, when every Bin carries Evidence `e` and the CUSUM starts at 0, the CUSUM of a Detecting_Family grows by exactly `e` per Bin until it reaches `2 × onsetThreshold`, after which it stays there.

**Validates: Requirements 27.20, 17.1, 17.9**
Strategy: generate `e > 0`, run `n` Bins of constant Evidence `e`, assert `cusum_i = min(cap, i * e)` for every `i` up to and beyond the Bin where `i * e` first exceeds the cap. Piece: 6.

### Property 21: Non-strict Beta-Binomial-shaped identity

*For all* valid priors and repeated `k` of `n`, when the same `k` of `n` repeats for successive Bins, the Family_Dark_Share mean moves from its value before the repetition towards `k / n` and never passes it, and may stay where it is once the window of piece 4 is full of that same share.

**Validates: Requirements 27.21, 15.1, 15.2, 15.4**
Strategy: generate `n`, `k <= n`, and an arbitrary starting window state, repeat the same `k/n` observation for up to `M + 2` Bins, assert the mean sequence is monotone towards `k/n` (non-strictly — consecutive means may be equal once the window is saturated) and never overshoots it. This is the "non-strict" identity Decision 24 introduces in place of the original strict Beta-Binomial update property. Piece: 4.

### Property 22: HMM settles at its stationary distribution with no evidence

*For all* valid transition-probability pairs `(pIn, pOut)`, when the Evidence is 0 for every Block and Bin, the two-state forward probability settles at `pIn / (pIn + pOut)` for the outage state within a tolerance fixed in the test.

**Validates: Requirements 27.22, 18.10**
Strategy: generate `pIn`, `pOut` in `(0, 0.5)`, run the forward step for enough Bins to converge (a few multiples of `1 / min(pIn, pOut)`), assert `|p - pIn/(pIn+pOut)| < tolerance`. Piece: 7.

### Property 23: One-Block zone Evidence equals that Block's Evidence

*For all* valid inputs, when a Zone has exactly one Block, the zone Evidence fed to the hidden Markov forward step equals that Block's own Evidence for that Bin, unchanged.

**Validates: Requirements 27.23, 18.3**
Strategy: generate a one-Block Zone (1 to 3 Families inside it) and a Bin's per-Family Evidence values, compute the Block_Statistic-equivalent "this Bin only" Evidence via `blockWeights`, assert it equals the zone Evidence passed to `forwardStep`. Piece: 7.

### Property 24: Kalman and fusion identities with one measurement and no noise

*For all* valid level states, when the Kalman filter of piece 3c has exactly one measurement and zero process and measurement noise, it returns that measurement as the filtered value; and the fusion of piece 9 with exactly one Family returns that Family's own estimate.

**Validates: Requirements 27.24, 14.7, 20.8**
Strategy: generate a measurement `y` and an arbitrary prior `(x, P)` with `P > 0`, run one step with `q = r = 0`, assert `x' = y`; separately generate one Family_Dark_Share `(mean, variance)`, run `fuseDarkShare` with only that Family, assert the result equals it exactly. Piece: 3c, 9.

### Property 25: A rise in the level never raises Evidence

*For all* valid level states, raising the value (holding the filter state before the step equal) does not raise the level Evidence.

**Validates: Requirements 27.25, 14.13**
Strategy: generate a filter state and two values `y1 < y2`, run one step from the same prior state with each, assert `evidence(y2) <= evidence(y1)` — this follows from the derivative argument in "Piece 3: Evidence" (3c), that `dE/dz < 0` everywhere, so it is checked here as a black-box monotonicity property across randomly sampled `z`, not re-deriving the calculus. Piece: 3c.

### Property 26: Forward-step odds multiply by `exp(E)`

*For all* valid inputs, the odds of the outage state after one forward step equal the predicted odds (before the Evidence of this Bin is applied) multiplied by `exp(E)` for the zone Evidence `E` of that Bin.

**Validates: Requirements 27.26, 18.1**
Strategy: generate a prior `p`, transition probabilities, and `E`, compute `predictedOdds` and `posteriorOdds` via `forwardStep`, assert `posteriorOdds / predictedOdds` equals `exp(E)` within floating-point tolerance. Piece: 7.

### Property 27: Dark-share parameter cap and unforgotten prior

*For all* valid sequences of observations, the two Beta-shaped parameters `α + β` of a Family_Dark_Share never exceed `n + 1`, and 100 Bins of the same `k` of `n` leave the Jeffreys prior's contribution to the mean non-zero (it never reduces to exactly `k/n`).

**Validates: Requirements 27.27, 15.2, 15.4**
Strategy: generate arbitrary observation sequences (varying `n`, `k` per Bin) over 1 to 150 Bins, assert `α + β <= n + 1` at every Bin using the current Bin's `n`; separately, run the 0-of-3-repeated-100-times case and assert the mean stays at exactly `0.125`, never drifting to `0`. Piece: 4.

### Property 28: Block and fusion weights sum to one

*For all* valid Blocks, the weights used by the Onset_Statistic/forward-step weighted mean (Requirement 18.4, 18.5) and the weights used by the within-Block fusion mean (Requirement 20.4) each sum to exactly 1.

**Validates: Requirements 27.28, 18.4, 18.5, 20.4**
Strategy: generate 1 to 5 Families in a Block with arbitrary devices-expected values (including the all-zero case, which exercises the equal-weight branch), compute `blockWeights` and the fusion weights, assert each weight array sums to `1` within floating-point tolerance. Piece: 6, 7, 9.

### Property 29: Attribution kind is stable after its first threshold crossing

*For all* valid sequences of Attribution_Weights within one Episode, once the SPRT statistic has crossed a threshold and a kind is decided, the reported kind does not change for the rest of that Episode (outside of a Late_Window replay).

**Validates: Requirements 27.29, 19.22**
Strategy: generate a sequence of weights that crosses a threshold partway through, continue the sequence with arbitrary further weights (including ones that would cross the opposite threshold if the statistic were not absorbed), assert `attribution.kind` reported at every later Bin of the same Episode equals the kind decided at the first crossing. Piece: 8.

### Property 30: A frozen level filter does not move while an Episode is open

*For all* valid level series and all Episode intervals inside them, the committed filter state `(x, P)` of a level signal and its predicted variance at every Bin during which an Episode is open in the Zone equal their values at the Bin before the Episode opened, whatever the values of those Bins are, including values beyond the gate and missing values.

**Validates: Requirements 27.30, 14.14, 14.19, 11.10**
Strategy: generate a level series of 20 to 80 Bins (`fc.array(fc.option(fc.double))` with a mix of normal values and drops of 5 to 40 spread units), a Baseline, and an Episode interval `[i, j)` with `0 < i < j <= length`; run `levelStep` and the Zone's commit rule over the series with the Episode flag set for those Bins; assert that the committed `(x, P)` equals the pair committed at Bin `i - 1` for every Bin in `[i, j]` (the Bin where the Episode closes is committed only when no Episode is open at its start). A separate example test (not a property) holds the two hand traces of Decision 35: a ten-Bin drop with an Episode open leaves `P` unchanged, and a step that persists with no Episode open is learnt again. Piece: 3c, Episode lifecycle.

### Property 31: The frequency Evidence is the same for a deviation and its mirror image

*For all* valid standardised innovations `z` and all `D` above zero, the two-sided frequency Evidence `E₂(z, D)` equals `E₂(-z, D)` within floating-point tolerance, and is never lower than `E₂(0, D)`.

**Validates: Requirements 27.31, 42.3, 42.4**
Strategy: generate `z` in `-80` to `80` and `D` in `0.5` to `50` with `fc.double({ noNaN: true })`; compute `E₂` through the log-sum-exp form that the design gives (the larger of the two exponents taken out), and assert `|E₂(z) - E₂(-z)| <= 1e-9 × max(1, |E₂(z)|)` and `E₂(z) >= E₂(0) - 1e-12`. The three hand values at `D = 10` (`-2.077` at `0`, `5.923` at `4` and at `-4`) are unit tests in the same file. Piece: 3c (frequency), 8.

### Property 32: A signal that is not an Evidence_Signal changes nothing that is weighed

*For all* valid inputs, changing the values of the signals of the grid Family that are not Evidence_Signals (`Nuclear`, `Solar`, `Wind onshore`, `Fossil gas`), including to missing, leaves the Evidence, `P_Outage`, the Level and the Attribution unchanged. The zone result still shows the changed values, as shown and not weighed.

**Validates: Requirements 27.32, 42.1**
Strategy: generate a Zone with a grid Family that has `Load` and optionally `real` (the Evidence_Signals) and one to four generation signals, run `updateZone` once, replace every generation series by an independent arbitrary series (`fc.array(fc.option(fc.double))`), run again from the same prior state, and assert that `evidence`, `pOutage`, `level`, `attribution` and the `EngineState` fields of the weighed signals are deep-equal, while the shown list differs. The Evidence_Signal flags are read from the registry fixture, so a generation signal that is flagged by mistake fails the test. Piece: 3c, 8, registry flag.

### Property 33: The Drop_Scale shapes the Evidence and does not cap it

*For all* valid `D` above zero, the level Evidence of an Observation at `z = -m` is finite for every `m` that is a finite number, does not fall as `m` rises, and is higher at `m = 2D` than at `m = D`.

**Validates: Requirements 27.33, 14.3**
Strategy: generate `D` in `0.1` to `100` and `m1 <= m2` in `0` to `100 × D`; compute `E(-m1, D)` and `E(-m2, D)` through `lnPhiDifference` (so that the difference of two tail values does not underflow), and assert both are finite, `E(-m2) >= E(-m1) - 1e-9`, and `E(-2D) > E(-D)`. The real-data example (Iberian demand, `z = -41.1` with `D = 10`, Evidence 355.5 at rest) is a unit test, since it shows the same claim on an actual series. Piece: 3c.

### Property 34: The earlier-week figures add up and are ordered as the reference orders them

*For all* lists of earlier-week zones, `earlierWeeksSummary` gives `windows` equal to the length of the list, `zoneHours` equal to `8 × windows`, week and Event counts that add up to `windows`, quantiles with `p50 <= p90 <= p99 <= max` where `max` is the largest peak share, for each of the eight rows `ofWhichInAffectedCountries <= falseAlarms <= windows`, a `falseAlarms` that does not rise when `minShare` rises with the other two conditions fixed and is at most that of the `(3, 2)` row when read at the `(5, 3)` row of the same `minShare`, and a `highestPeaks` list of `min(25, windows)` zones ordered by peak share from the highest and then by Event, week and country in ascending order, with every zone outside it having a peak share not above the last one inside it. A permutation of the list gives an equal summary, and `earlierWeekZones` returns no country with fewer than 10 Connected probes.

**Validates: Requirements 38.2, 38.3, 38.4, 38.5, 38.7**
Strategy: generate 0 to 400 zones with `fc.record` (Event from 13 ids, week from 1, 2, 3, `cc` from two letters, `probesConnected` 10 to 400, `peakDisconnected20min` 0 to `probesConnected`, `operatorsInPeak` 0 to 6, `affectedInEvent` boolean, peak share computed as the rounded ratio), with unique `(event, week, cc)` triples; assert each clause on `earlierWeeksSummary`, and for the permutation clause shuffle the input with `fc.shuffledSubarray`. For the last clause generate raw country lists with `probesConnected` 0 to 30 and assert `earlierWeekZones` keeps exactly those with 10 or more. The equality of the real figures with `reference/earlier-weeks.json` is the acceptance gate, not a property. Piece: reference statistics.

### Property 35: The headline says what the body says

*For all* valid Scoreboard bodies, every figure of the `headline` equals the figure recomputed from the body: the Events detected at each Level equal the number of detection rows that reached it; `falseBlackoutAlarms` equals the number of measurement-group entries of kind `electrical` in the list of `confirmed`; each rate equals `alarms ÷ zone-hours × 1,000` when `alarms > 0` and equals the exact limit `2.996 ÷ N × 1,000` with `isUpperBound` true when `alarms = 0` and `N > 0`, so it is never 0 for a positive `N`, and its `upperLimit95` is never below it; `boundedNotVerified` is true exactly when `N < 10,000`; a median delay is `"not defined"` exactly when no Event was detected at that Level, and otherwise equals the median of the delays of the detected Events with a negative delay kept; `gateStatus` and `settingsHash` equal the top-level `result` and `settingsHash`; and every numeric figure carries a unit, a non-empty `sourceId` and a certainty.

**Validates: Requirements 40.9, 40.10, 40.11, 40.13, 26.8, 26.9**
Strategy: generate a body with `fc.record` (13 detection rows with `watchDetected`, `confirmedDetected` and delays that may be negative, `confirmedList` entries over the three kinds and the two groups, zone-hour strata with counts from 0 to 20,000, `result` from three values, a hash of 8 hex characters); run `buildHeadline`; assert each clause against an independent recomputation written in the test. Include bodies with no Event detected, with zero alarms and with `N = 0` (the rate is `"not run"`). Piece: Scoreboard (`scripts/validate/scoreboard.ts`, tested with the property file next to it).

### Requirement 27.14: hand-computed identity per recursion

This acceptance criterion is not expressed as a property above because it does not ask for a universally quantified claim: it asks for one worked example per recursion, computed independently of the implementation. That example already exists, as a literal-valued unit test, for the baseline median/MAD, the Fleet_Drift EWMA, the device and level Evidence formulas, the level Kalman filter, the Beta-Binomial-shaped dark-share update, the Late_Window replay, the CUSUM, the hidden Markov forward step, the SPRT and the fusion — each one given in "The nine pieces, part 1" and "part 2" above and listed again in "Testing Strategy" below. Requirement 27.14 is satisfied by those unit tests, not by a Property N entry.

## Error Handling

Every error the Engine can produce is a value, not an exception (Requirement 1.8); `EngineResult<T>` is `{ ok: true, value: T } | { ok: false, error: EngineError }` and every public entry point (`updateZone`, `loadSettings`, the Reference_Statistics where they can fail) returns it rather than throwing.

| Condition | `EngineError.code` | Where caught | Requirement |
| --- | --- | --- | --- |
| A non-finite number reaches an input where a finite number is required | `non_finite_input` | At the boundary of every public function, before any piece runs | 1.8 |
| Two Witness_Descriptors name the same Family | `duplicate_family` | Step 1 of "Order of one update" | 12.9 |
| A Witness_Descriptor is missing its Block id, detects flag or feeds-attribution flag | `incomplete_descriptor` | Step 1 | 12.10, 30.1 |
| An Observation names a Family with no Witness_Descriptor | `unknown_family` | Step 1 | 12.11 |
| An Observation arrives for a Bin older than the Late_Window | not an `EngineError` — a typed per-Observation result `"too late"`, since the rest of the zone update still proceeds | Step 2 | 16.3 |
| The incomplete-beta continued fraction does not converge within `incompleteBetaMaxIterations` | surfaces as a non-finite intermediate result, caught by the `non_finite_input` boundary check on the next value that depends on it | `stats/incomplete-beta.ts`'s caller | 3.4 (explicit absent value, never silently wrong) |
| A statistics function receives an empty list (`median`, `mad` with zero values) | an explicit absent value (`null`), not `0` or `NaN` | the function itself | 3.4 |
| The Beta_Match of a mean and variance fits no Beta distribution | `fullRangeNoBetaFit: true` on the `IntervalFact`, not an `EngineError` — this is an expected, reportable condition, not a failure | `stats/beta.ts`'s `betaMatch` | 3.6, 15.9, 20.10 |
| A Family has no declared Block (should be impossible given `incomplete_descriptor` above, but checked again at the point Blocks are formed, as a defence against a Block derived incorrectly elsewhere) | `incomplete_descriptor` (reused; not treated as its own Block) | Block-forming step inside `blockWeights` | 21.11 |
| `settings.test.ts` finds a setting with no `kind`, or an `assumption` with no `meaning` | not an `EngineError` (this is a build-time test failure, not a runtime value) | `settings.test.ts` | 35.6, 35.7 |
| A Cadence_Floor's named fixture file is absent when `measure-cadence.test.ts` re-measures it | test failure naming the file, not an `EngineError` | `measure-cadence.test.ts` | 37.4 |
| An adapter cannot parse a fixture the Validator needs (Adapter_Error) | not an `EngineError` (the engine never sees the unparsed payload); reported by `scripts/validate` as a distinct status, kept apart from `not_run` and from a mismatch | `scripts/validate/wiring.ts` | 10.12 |
| `npm run validate` exit codes | see "Exit codes" table above | `scripts/validate/main.ts` | 10.6, 1.6 |
| A `controls*.json` is not valid JSON, has `error` set, or has no `data` list | `adapter_error` naming the file, kept apart from `not_run` and from a mismatch | `scripts/validate/ioda-controls.ts` | 10.12, 39.2 |
| A country is absent from a `controls*.json`, or one of its signals is | not an error: the series is missing, the Family has no Evidence and is listed as without data | `scripts/validate/ioda-controls.ts` | 39.4, 39.5 |
| Exactly one file of an earlier-week RIPE Atlas pair is present, or neither | `not_run` naming the absent file, and the gate fails because the pair is committed | `scripts/validate/fixture-discovery.ts` | 31.5, 31.6, 31.9 |
| A grid file name holds a country code that is not ISO 3166-1 alpha-2 | `adapter_error` naming the file | `scripts/validate/fixture-discovery.ts` | 45.2 |
| `engineStatisticsFor` gets an unknown Event, an unknown or ambiguous name, or a name that was not computed | `undefined`, which the lab reports as `no-engine-value`; not an `EngineError` | `statistics/engine-statistics.ts` | 41.3, 41.5 |
| A request of `npm run fixtures:fetch` fails, times out after 120 s, or its window has no probe file to take the countries from | listed in `failures` with the Event and the window, the other windows go on, exit code non-zero at the end | `scripts/fixtures-fetch/run.ts` | 39.9, 39.10 |
| A Calibration_Window cannot be read | the calibrated figures are `"not run"` with the file named; no factor is substituted | `scripts/validate/calibration.ts` | 47.7 |

No piece throws. `boundaries.test.ts` additionally asserts (by parsing every source file with the TypeScript compiler API) that no module under `packages/engine/src` imports anything that could throw for an environment reason (no `fs`, no `fetch`, no `Date`), which is a static check rather than a runtime error path, listed here because it is the other half of "the Engine never throws": it cannot throw for a reason outside its own logic because it cannot reach any API that would.

## Testing Strategy

**Unit tests** (Vitest, one file per module, `*.test.ts`) cover:

- Every hand-computed literal example in "The nine pieces, part 1" and "part 2" (Requirement 27.14 above), each a direct call to the one pure function the example exercises.
- The statistics literals of Requirement 3.7, 3.8 (`lnPhiDifference`, `lnIncompleteBeta`).
- The known-artefact examples of Requirement 28 (chronic mass disconnection, the top-of-hour radio dip, backup-power dark-share vs. customer count, a device with several down events in one Bin counting once, routes-intact-but-devices-silent, a browser reporting "charging" with no battery read).
- Error paths: duplicate Family, incomplete descriptor, unknown Family, too-late Observation, empty-list statistics, no-Beta-fit interval — one example each, not a property, since these are discrete conditions rather than a space of inputs worth randomising (Requirement 12.9–12.11, 3.4, 3.6).
- `boundaries.test.ts` (static import check), `settings.test.ts` (kind/meaning completeness, hash literal), `measure-cadence.test.ts` (re-measurement equality).
- The Reference_Statistics against the literal numbers in "Reference statistics in the engine" and against `reference/expected.json`/`reference/iberia-witnesses.json`/`reference/earlier-weeks.json` via `scripts/validate` itself (this is the acceptance gate, run as `npm run validate`, not as a Vitest suite, though `scripts/validate`'s own comparison logic has unit tests for its tolerance rules). `earlier-weeks.test.ts` holds the four hand-checked zones of "Earlier-week reference statistics".
- `scripts/validate`: `ioda-controls.test.ts` (selection by `entityCode` on a trimmed two-country response, missing signal stays missing, never 0), `calibration.test.ts` (no window in both lists, 16,656 and 16,592 zone-hours, missing calibration file gives `"not run"`), `control-accounting.test.ts` (strata by Blocks with data, the exact Poisson limit (2.996 / N for none, 4.744 and 6.296 for one and two), the list of `confirmed` and its fixed sentence), `statistics-table-writer.test.ts` (the table does not change when a copy of `reference/` is altered, Requirement 41.9; agreement with the lab, Requirement 41.14) and `bundle-leak.test.ts` (the table is not in a bundle that does not call `engineStatisticsFor`). A lint test fails on any `.mjs` file at the repository root (Requirement 46.3).
- `scripts/fixtures-fetch/run.test.ts` gains the 52 controls jobs with a fake `fetch`: URL form, country list from a trimmed probe file, a 500 and a timeout in two windows, non-zero exit, no overwrite.
- Grid fixtures found by name (Requirement 45): a temporary Event folder with a trimmed `public_power.xx.json` is picked up with no code change, and an Event with none keeps the kind `undetermined`.

**Property tests** (fast-check, `*.property.test.ts` next to the code, minimum 100 runs each, per `.kiro/steering/tech.md`) are Properties 1–13 and 15–35 above (Requirement 27.14, covered by the hand-computed identity note after Property 35, is unit tests, not a property test). Property 35 sits next to `scripts/validate/scoreboard.ts` and the others next to the code they test. Each test file tags its `it`/`test` block with a comment in the form:

```ts
// Feature: detection-engine, Property 7: For all valid n and p0 in the open interval 0 to 1,
// the Evidence of 0 silent devices SHALL equal -ln(n + 1)
```

**Balance.** Property tests carry the weight of input-space coverage (every numeric formula, every monotonicity claim, every identity); unit tests carry the weight of "this is the one example a human checked by hand" and the discrete error conditions a generator would rarely hit by chance. Neither substitutes for the acceptance gate: `npm run validate` against the 13 reference Events is the final check that the whole assembled system, not just its pieces in isolation, reproduces an independent analysis.

## Requirements traceability

| Requirement | Design location |
| --- | --- |
| 1 (purity/portability) | "Architecture" dependency rule, `boundaries.test.ts`; "CPU argument"; Public types (no Node types) |
| 2 (Facts) | "Public types" `Fact`/`IntervalFact`; `ZoneResult` |
| 3 (statistics functions) | "Statistics primitives" |
| 4 (probe statistic) | "Reference statistics in the engine", `probeStatistic` |
| 5 (observatory statistic) | `observatoryStatistic`, fixture discovery (earlier weeks) |
| 6 (routing statistic) | `routingStatistic` |
| 7 (control statistic/settings table) | `controlStatistic`, `settingsTable`, Scoreboard section 7 |
| 8 (heartbeat statistic) | `heartbeatStatistic`, "Heartbeat comparison on the Iberian Event" |
| 9 (grid statistics) | `gridStatistic`, `frequencyStatistic` |
| 10 (validate command/gate) | "Exit codes", "'Not run' and partial result rules", Scoreboard sections 1–2, 10.13 in "Earlier-week reference statistics" |
| 11 (baseline/fleet drift) | Piece 1, Piece 2, `EngineState.slots`/`sameDayWindow`/`fleetDrift` |
| 12 (witness input/staleness) | "Order of one update" step 1, Error Handling table |
| 13 (device Evidence) | Piece 3a, 3b, Property 2, 7, 17 |
| 14 (level Evidence) | Piece 3c, Property 13, 24, 25 |
| 15 (dark share per Family) | Piece 4, Property 1, 10, 21, 27 |
| 16 (late data) | Piece 5, "Late-data replay scope", Property 11 |
| 17 (onset) | Piece 6, Property 19, 20 |
| 18 (P(outage)) | Piece 7, Property 22, 23, 26, 28 |
| 19 (attribution) | Piece 8, Property 12, 29 |
| 20 (fused dark share) | Piece 9, Property 8, 9, 24 |
| 21 (levels/kind/alert) | "Levels", Property 16, 28 |
| 22 (magnitude) | "Piece 9: Magnitude", Property 18 |
| 23 (hindsight) | "Hindsight" |
| 24 (determinism/state) | `EngineState`, Property 3, 4 |
| 25 (settings fixed before measuring) | "The settings file" |
| 26 (scoreboard) | "Scoreboard design" (including `headline`, "Control accounting and false alarms", "Calibration and measurement windows") |
| 27 (properties) | "Correctness Properties" (Properties 1 to 13 and 15 to 35) |
| 28 (known artefacts) | "Testing Strategy" known-artefact unit tests; Piece 1 (chronic disconnection), Piece 3b (radio dip, folded into pooled `p0`'s per-Family treatment) |
| 29 (method document) | "The settings file" assumptions list, Scoreboard field citations (`docs/METHOD.md` is prose referencing these; not produced by this spec's code but its content is fixed by this design) |
| 30 (registry family declarations) | "Architecture" (registry change scope), `WitnessDescriptor` type |
| 31 (earlier-week fixtures) | "Fixture discovery" |
| 32 (disagreement shown) | `ZoneResult.disagreements`, Scoreboard section 9 |
| 33 (no hand-typed statistic) | "Scoreboard design" closing paragraph |
| 34 (Red Eléctrica not rescaled) | `Fact` construction for `grid` Family Red Eléctrica Observations (no unit conversion in piece 3c for that source) |
| 35 (every setting has a kind) | "The settings file" |
| 36 (episode lifecycle) | "Episode lifecycle" under Piece 7, "Could not decide" item on confirmation |
| 37 (measured cadence floors) | `scripts/measure-cadence.ts`, "The settings file" `cadenceFloor.*` rows |
| 38 (earlier-week reference statistics) | "Earlier-week reference statistics" (`earlierWeekZones`, `earlierWeeksSummary`, the four hand-checked zones), "Fixture discovery", Property 34, acceptance gate through Requirement 10.13 |
| 39 (second witness in the controls, fetch script) | "IODA controls" (reading by `entityCode`, missing is not zero, the 52 requests, the 120 s timeout), "Control accounting and false alarms", Error Handling rows for `controls*.json` |
| 40 (honest scoreboard for the controls) | "Control accounting and false alarms", "`headline`", `SCOREBOARD.md` sections 1 and 4, Property 35 |
| 41 (engine statistics export) | "The engine statistics export" (resolution rule, names, table, size, bundle exclusion, the lab tests that change), Module layout `statistics/` and `generated/` |
| 42 (grid demand and frequency evidence) | Piece 3c (two-sided `E₂`), piece 8 (grid weights), Properties 31 and 32 |
| 43 (baseline slot and its storage) | Piece 1 (slot ring), "The settings file" `baselineSlot` row |
| 44 (look at real data first) | "Process: the lab is used while writing each statistic" |
| 45 (grid witnesses of other Events) | "Grid fixtures by name", `gridWitnessEvents` and `headline.eventsWithGridWitness`, the grid-fixture unit test |
| 46 (scratch files in the cache folder) | "Process: the lab is used while writing each statistic", item 5; the lint test of `scripts/` |
| 47 (calibration and measurement never share windows) | "Calibration and measurement windows" (`windowGroup`, the two lists), piece 6 (factor), `SCOREBOARD.md` section 10 |

Updated criteria, read with the rows above: 10.13 (earlier-week comparison in the gate) is in "Fixture discovery" and "Exit codes"; 11.10 and 14.14 to 14.19 (the Frozen_Filter) are in piece 3c and Property 30; 14.3 with the Drop_Scale in piece 3c and Property 33; 18.12 (equal weights of two demand series) in piece 8; 19.6, 19.14 and 19.22 (routes once per Episode, absorbing test) in piece 8 and Property 29; 25.14 to 25.17 (assumption settings, no `levelMaxDrop`) in "The settings file"; 26.10 and 26.14 in "Calibration and measurement windows"; 27.30 to 27.33 in Properties 30 to 33; 30.8 to 30.12 (registry fields `baselineSlot`, evidence flag, served Zones) in the registry change of "Architecture"; 31.1 to 31.9 in "Fixture discovery"; 36.7 and 36.8 (quiet-close rule) in "Episode lifecycle".

## Settled by the user

Answers the user gave:

1. The settings-table rows have no delay; it is reported as "not defined".
2. The same-day minimum is 4 bins.
3. Cadence floors are measured from the committed fixtures by a script, committed with the fixture names, and re-measured by a test.
4. Inside a block, families with devices expected share the whole weight and the others get zero. Live, the routes observation is the latest ratio, re-used and never added twice.
5. No other detector.

Corrections A to K:

- A: the outage comes on top of the baseline, using the incomplete-beta formula.
- B: Jeffreys p0 from the summed baseline counts, with no clamp.
- C: the level filter runs on the spread-scaled deviation, with a uniform drop alternative up to D and an innovation gate.
- D: dark share with the four constraints and a memory cut at Episode open and close.
- E: CUSUM with no drift, a block weighted mean, a sum across blocks, and a cap at twice the threshold.
- F: a two-state model with derived transitions, likelihood ratio exp(E), Recovering as a label, and close below one half.
- G: grid and frequency weights are their own level evidence. Counts with a Jeffreys prior apply to routes only. The test starts at zero at Episode open.
- H: memoryless fusion with inverse-variance weights inside a block.
- I: watch and confirmed defined by the onset threshold and ln(1/blockErrorRate), with no detectionThreshold.
- J: no smoother; hindsight is a re-run.
- K: every setting is tagged derived, measured or assumption.

The design's own choices made within these limits are not user decisions: the (Σ wᵢσᵢ)² variance rule, the one-hour baseline slot (5 minutes for radio only), the windowed Jeffreys posterior with M = 5, q = 0.5, gate 4, D = 10 and L = 12. Each of them is argued in its piece and open to review.

Answers of the second round (Decisions 33 to 52 of `requirements.md`):

1. **Gate frozen in an Episode.** While an Episode is open the level filter neither corrects nor predicts. With no Episode open the gate works as designed and a level beyond it for long enough is learnt again (Decision 35).
2. **Rename.** `levelMaxDrop` and Maximum_Drop become `levelDropScale` and Drop_Scale. The scale shapes the outage hypothesis and does not cap the Evidence (Decision 36).
3. **Baseline slot.** One hour by default, five minutes for the radio Family only, declared in the registry (Decision 38).
4. **Rewordings accepted.** The late-data snapshot per Zone, the Family_Dark_Share as a windowed Jeffreys posterior, the Same_Day_Baseline of the probe statistic stopping before the Bin judged, and `p0` pooled per Family and Zone (Decision 39).
5. **`episodeQuietBins`.** An Episode whose P(outage) never reached one half closes after 3 Bins with the Onset_Statistic below the threshold, an assumption (Decision 40).
6. **Attribution is absorbing.** The test statistic itself is held at the threshold at the first crossing, and so is the answer, until the Episode closes; the replay of a late Observation can still change it (Decision 41).
7. **Demand-only grid evidence.** Only `Load` and `real` give Evidence, for detection and for attribution, with equal weights when a Zone has both; generation by fuel is shown and not weighed (Decision 42).
8. **Two-sided frequency, attribution only.** The frequency Evidence is symmetric in the sign and feeds the sequential test only; the registry says which Zones a series serves (Decision 43).
9. **Dilution accepted.** A Family that sees nothing dilutes a Family that sees a lot inside one Block, as the cost of not counting correlated witnesses twice; `docs/METHOD.md` says so (Decision 44).
10. **Calibration and measurement.** The onset threshold is calibrated on the earlier weeks 2 and 3. False alarms are reported on the Event windows and on the earlier week 1. The Scoreboard prints both lists of windows. The multiplier stays (Decision 45).
11. **Assumptions list.** The variance rule `(Σ wᵢ σᵢ)²`, `M = 5`, `q = 0.5`, the gate 4, `D = 10`, `L = 12`, the Fleet_Drift half-life of 4 weeks, `episodeQuietBins = 3` and the disagreement threshold are stated assumptions with a meaning sentence each. `gateRelearnBins` is not a setting in this design (Open 1) (Decision 46).
12. **`disagreementThreshold = 0.25`.** An assumption and not a measured value, and the settings file says so (Decision 46).
13. **Additions A to E of this round.** A: the earlier-week reference statistics and their committed fixtures (Decision 33). B: IODA controls as one multi-country response per window, read by `entityCode`, fetched by one request per window (Decision 47). C: the honest control scoreboard (Decision 48). D: the `headline` object and `engineStatisticsFor` through a generated, data-only table that keeps the Engine pure (Decisions 48 and 49). E: the process rules, grid fixtures found by name and scratch files only in `.cache/` (Decisions 50 to 52).

## Corrections of the user's text

A systematic re-check (throwaway Node scripts, run from `.cache/flcalc/` and deleted after use) of every literal number in this design and in `requirements.md` found:

1. **`I(0.1; 5, 7) = 0.002751`, not `0.002746`.** `requirements.md` Decision 22 itself already states `0.00275` and the design's "Piece 3: Evidence" section already carries the corrected `0.002751` with a note that "earlier notes gave `0.002746`". Recomputed independently here via the continued-fraction incomplete-beta implementation and via the direct binomial-tail sum `1 - Σ_{k=0}^{4} Binomial(k; 11, 0.1)`: both give `0.0027509635`, confirming `0.002751` to three significant figures and confirming `0.002746` was the error, not `0.002751`. No change needed; this is flagged because it is the one place the document narrates its own correction, and the renewed check found the document's correction, not the original figure, to be right.
2. All other literals checked — `-ln(11) = -2.398`, `E(4,10,0.1) = 2.200`, `-ln(8) = -2.079`, the `k=0..10` monotone table, the scaling counterexample `E(11,100,0.1) = -2.758` vs `E(22,200,0.1) = -3.007`, `onsetThreshold = ln(120000) = 11.695247...`, `blockThreshold = ln(20) = 2.995732...`, `ln(99) = 4.595120...`, the HMM resting probability `72/105264 = 0.00068399...`, the routes weights `+0.5947`/`-1.6740`, the level-evidence literals `E(0,10)=-2.077`, `E(-4,10)=6.616`, `E(4,10)=-3.743`, `E(-1.5,10)=-0.328`, the `Beta(0.5,3.5)` quantiles `q05=0.000603`, `q95=0.444067`, the `Beta(0.01,1)` mean `0.009901` and `q95=0.0059205`, and the fused-variance comparison (`varPooled=0.002126 < varB=0.0023549`; `varMix=0.003386 > varB`) — were recomputed independently and matched the document's stated values to the precision given. No further arithmetic corrections are needed.

## Could not decide

Most items that this section carried are settled by Decisions 35 to 46 and are recorded where they apply. What is still open is listed here, each with a recommendation.

### Open 1: Wording of `science.md` and the requirements

- **`gateRelearnBins` (Requirements 14.16, 14.17, 35 and 25.14, Decision 46).** Redundant: the re-lock Bin is `m ≥ 2 (Δ / g)² - 1`, which follows from `q`, `g` and the size of the shift (piece 3c, trace (b): `Δ = 12` gives Bin 17). *Recommendation:* reword 14.16 to "learnt again once the innovation is within the gate again as the predicted variance grows", drop `gateRelearnBins` from Decision 46 and 25.14, and keep the formula in `docs/METHOD.md`. If the user wants a fixed count anyway, the design would hold the filter gated until that many Bins have passed, and the Evidence of those Bins would be unchanged.
- **`science.md` grid wording.** `science.md` states "only the demand series give evidence" under attribution. Requirement 42.1 applies it to detection too, and this design does too. *Recommendation:* move the sentence to the Evidence piece.
- **`science.md` "measured per device" for citizen sensors.** Requirement 13.15 and Decision 39(d) pool `p0` over the Family, which this design follows. *Recommendation:* say "per Family and Zone" in `science.md`.
- **`science.md` "the two Kalman filters".** The design has one level filter, run per signal, and one local-level filter per Zone for a frequency series. *Recommendation:* reword to "the Kalman filter, on two units of measurement".
- **Requirement 15.1 "Beta-Binomial update".** Accepted by Decision 39(b) as the windowed Jeffreys posterior. No change is needed beyond that wording.

### Open 2: Calibration of the onset threshold

- **The baseline mix of the calibration windows.** Windows of week 2 have one earlier week (week 3) and windows of week 3 have none, so both use the Same_Day_Baseline, while the Event windows (three earlier weeks) and the week 1 windows (two) use the Hour_Of_Week_Baseline (piece 6). The factor is measured on one baseline mix and applied to another. *Recommendation:* keep Decision 45 and report the false alarms by Baseline_Kind (Requirement 11.13), so the effect is visible. A fix would need more earlier-week fixtures.
- **Resolution.** 16,656 zone-hours of calibration at a target of 1 per 10,000 give 1.67 expected false alarms, so `thr_empirical` rests on at most one crossing. *Recommendation:* accept it and print the crossing count; the factor is never below 1, so a lucky quiet sample cannot lower the derived threshold.

### Open 3: Frequency

- **The one-value-per-Bin rule for frequency** (largest excursion from the median of the previous Bin, piece 3c) is this design's own choice, argued there. It is untested on real history because the Iberian fixture holds 60 seconds before the onset, so its baseline has never been measured. *Recommendation:* keep it, and check the baseline distribution of `d` when a longer frequency fixture exists.
- **A shift of frequency level shows once.** The next Bin takes the new level as its reference. This is accepted for attribution because the test is absorbed at the first crossing.

### Open 4: `docs/METHOD.md`

- **"Level" and "Episode".** The Level is recomputed each Bin and has no memory. The Episode is stateful and opens at the first `watch` (Requirement 36). The baseline freeze, the filter freeze, the dark-share cut and the attribution start key off Episode transitions only. `docs/METHOD.md` should say so, because `science.md` uses "event is open" for the Episode.

### Open 5: The lab, `compare` and the requirements

- **A third lab test breaks.** Requirement 41.12 and 41.13 name two tests of `server.test.ts`. The first test of "compare with the real repository" in `compare-tool.test.ts` also expects `not-built-yet` on the real engine and fails once the export exists. *Recommendation:* amend 41.12 to allow that test, and change it to the `vi.doMock("@flatline/engine", () => ({}))` pattern. Requirement 41.13 says the `not-built-yet` states stay tested "by the tests that use a filtered repository". That holds for `scoreboard` (the file is hidden by `createFilteredRepo`). It does not hold for `compare`: `hideEngine` hides `packages/engine` under the filtered root, but the lab imports `@flatline/engine` from its own `node_modules`, so the state is not reached that way. The mock is the only test of that state.
- **Tolerance differs for hertz, megawatts and seconds.** Requirement 10.3 asks for equality of values in seconds, hertz and megawatts after rounding. The lab classes every numeric leaf that is not in its `COUNT_LEAVES` as `number` and passes it within 0.02 (`minHz`, `minAtUtc`, `secondsFromOnset`, `medianBefore` and so on). A statistic that differs from the reference by less than 0.02 passes `compare` and fails the Validator, so Requirement 41.14 (the two agree) holds only when the values are equal. *Recommendation:* keep the lab unchanged (Requirement 41.12) and word 41.14 as "agree whenever the engine value equals the reference value or differs from it by more than the lab's tolerance", or add those leaves to `COUNT_LEAVES` in a separate change.
- **`dist` is not needed by tests (resolved, Decision 58).** The lab reaches the Engine through the workspace link and `exports`, which point at `dist`. The Vitest configuration aliases `@flatline/engine` to `packages/engine/src/index.ts`, so tests never run against a stale build, and `npm run mcp` builds the Engine before it starts the server.
- **Top-level earlier-week figures are outside the lab.** `loadEntries` reads `earlierWeeks.week<K>.*` and `highestPeaks` only. `windows`, `zoneHours`, the quantiles, the settings rows and `affectedCountriesInEarlierWeeks` are compared by `npm run validate` and cannot be asked through `compare`. No change is proposed.

### Open 6: The IODA adapter and the controls files

- **The adapter does not choose by `entityCode`.** `parseSignals(input, zone)` gives every series of the response the zone it is called with. Requirement 39.2 says the Validator reads the controls "with the IODA adapter" and chooses the country by `entityCode`. This design does the choice in `scripts/validate/ioda-controls.ts` (`selectCountry`), and then calls the adapter, which leaves `packages/adapters` unchanged. *Alternative:* an optional `entityCode` argument on `parseSignals`, with a contract test. It is a small change, but it touches an adapter that has no other reason to change. *Recommendation:* keep the selection in the Validator, and reword 39.2 to "reads each of those files through the IODA adapter after selecting the series of the country by `entityCode`".
- **Series steps in the controls files.** The first series of the Iberia controls file has a 1,800-second step and 17 values, so a control Bin of 5 minutes is not a native sample. Bin conversion follows Requirement 42.8 and piece 3c, and the 2022 and 2023 windows hold five datasources against eight.
