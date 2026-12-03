# Design Document

## Overview

The Catalog_Builder reads fixtures, reference files and the Scenario, and calls one pure function, `buildBundle`, once per bundle. `buildBundle` steps the engine with the Detector_Run, runs the Hindsight_Run, and shapes the output as a `ReplayBundle`. The next spec (live reading) calls the same function with observations from the network.

The engine, the adapters, `reference/`, `validation/` and the settings file are not changed. New code is under `scripts/build-catalog/` and `catalog/`. Four approved changes reach outside that folder, listed under "Changes outside the folder".

## Architecture

Data flow: fixtures or Scenario, then `BuildInput`, then `buildBundle` (Detector_Run, Hindsight_Run, counts, cells, series), then validation and the budget check, then `catalog/`. Only `main.ts` touches the file system.

## Components and Interfaces

All files stay at or under 150 lines. Test files sit next to the code.

| File | Job |
| --- | --- |
| `scripts/build-catalog/bundle.ts` | `buildBundle(input): BuildResult`. Pure. |
| `scripts/build-catalog/steps.ts` | Calls the Detector_Run per zone and the Hindsight_Run; returns `ZoneResult` lists. |
| `scripts/build-catalog/counts.ts` | `familyCounts` and `beaconCells` from observations and device positions. |
| `scripts/build-catalog/cells.ts` | The 100 km grid: cell id, cell centre. |
| `scripts/build-catalog/series.ts` | One `WitnessSeries` per Family and zone. |
| `scripts/build-catalog/names.ts` | Event names (a place and a date), one table keyed by event id. |
| `scripts/build-catalog/fixtures.ts` | Reads fixtures through the `FixtureFs` and `loadWindow` of `scripts/validate`; returns `BuildInput`. |
| `scripts/build-catalog/budget.ts` | Gzip level 9 size, bin-length fallback. |
| `scripts/build-catalog/index-file.ts` | `CatalogIndex` and `generatedAt`. |
| `scripts/build-catalog/main.ts` | The only file that writes. |
| `scripts/build-catalog/scenario/scenario.json` | The Scenario, plain data. |
| `scripts/build-catalog/simulate.ts` | Seeded generator: Scenario to observations and reports. |
| `scripts/build-catalog/simulation.ts` | Calls `buildBundle` with the simulated input. |

`package.json` gets one line: `"build:catalog": "tsc -b packages/engine packages/adapters packages/catalog-types 1>&2 && node scripts/build-catalog/main.ts"`.

### The one function

```ts
buildBundle(input: {
  id: string; kind: BundleKind; name: string; timeZone: string;
  zones: readonly Zone[]; zoneTimeZones: Record<Zone, string>;
  start: Bin; binCount: number; binStride: number;      // stride in Engine_Bins
  observations: Record<Zone, readonly (readonly Observation[])[]>;  // per Engine_Bin
  reports: Record<Zone, readonly (readonly HeartbeatReport[])[]>;
  descriptors: Record<Zone, readonly ZoneWitness[]>;
  devices: readonly { family: FamilyId; zone: Zone; lat: number; lon: number; id: string }[];
  settings: DetectorSettings; counts: AttributionCounts;
  creditLines: readonly string[]; account: VerifiedAccount;
  missingWitnesses: readonly string[];                  // registry ids, ascending
  factSource: "recorded" | "simulation";
}): EngineResult<ReplayBundle>
```

It does no I/O. Device ids are used to count and are dropped before output (Requirement 3.4).

## Data Models

`ReplayBundle` gains `missingWitnesses: readonly string[]`, and `CatalogEntry` gains `missingWitnesses: readonly string[]` and `hoursAfterOnset: number` (Requirements 10 and 12). No other type changes. `BuildInput` (the argument above) is local to `scripts/build-catalog/`. The Scenario is JSON with the keys `seed`, `start`, `zones` (code, time zone, neighbours, darkAtMinute, silentShare, recoveryMinutes, devices per Family, demand, `internetOnly`) and `families`.

## Decisions

- **Reuse of the Detector_Run.** `runZoneWindow` discards each `ZoneResult`, and it loops over the constant 96 bins. I add two optional fields to its `RunOptions`: `onBin(bin, result)` and `bins` (default 96). With neither set, the behaviour is unchanged, and a test shows the summary is equal with and without them. This is the only edit in `scripts/validate/`. `npm run validate` is not run, because it rewrites the scoreboard.
- **Window.** The fixtures of a recorded event run from 5 hours before the onset to 3 hours after it (`fixtures/README.md`). The window is therefore 8 hours, 96 Engine_Bins, the same as the validation window, and `hoursAfterOnset` is 3. Recovery after 3 hours is not in the recorded fixtures and is not shown; only the simulation shows a recovery. The window length is read from the data, so a longer fixture would give a longer bundle, up to 24 hours.
- **Simulation window.** 5 hours before the first zone goes dark and 13 hours after, 18 hours, so that a cascade and a staged recovery both fit. `hoursAfterOnset` is 13.
- **`hoursAfterOnset`.** `index-file.ts` computes it as `(lastBin + 300 - assumedOnsetUtc) / 3600` from the bundle, using the Engine_Bin length even when the bundle keeps every k-th bin, because the data reaches that far. Nothing is typed.
- **`missingWitnesses`.** `fixtures.ts` knows which registry witnesses have no fixture for the event and passes the ids, sorted, in `BuildInput`. `buildBundle` copies them to the bundle and the index copies them to the entry. An absent witness gives no series and no Fact; it is never an all-null series.
- **Hindsight.** `hindsightCurve` starts from `createZoneState(zone, start)` and re-runs the window with every observation. With no late data it gives the same figures as the real-time run, with `hindsight` true and `provisional` false. The bundle says nothing more than that.
- **Bundle bin length.** The engine always runs at 5 minutes. The bundle keeps every k-th Engine_Bin, with k taken from 1, 2, 3, 4, 6 until the file is within 600 KB gzip level 9, the measure `apps/web/build/sizes.ts` uses. A 12-zone simulation is likely to need k greater than 1. The build log states k per file.
- **`generatedAt`.** The ISO time of the latest last bin over the bundles of the run. No clock is read. A different set of bundles gives a different value, which is a change of inputs.
- **Counts.** For the probe Family, `expected` is `n` and `silent` is `silentDeviceIds.length` of the engine observation. For heartbeat Families, the engine does not expose `k` and `n` in its result. The first task checks whether `countHeartbeat` applied to the `gapRings` of the final state gives them; if not, those Facts are null, which the interface leaves out. Facts have unit `count`, certainty `measured` for recorded bundles, `sourceId` of the registry ids, `observedAt` the bin and `retrievedAt` the bin (the convention of the validation run).
- **Beacon_Cells.** Latitude bands of 1 degree (about 111 km). The longitude step of a band is the smallest whole number of degrees whose width at the highest latitude of the band is at least 100 km. `cellId` is `x/y` of the band and step, `cellSizeKm` is 100, the position is the cell centre. `count` is the devices of the cell that are not silent in the bin, so it falls when devices go quiet, which is what `BeaconLayer` fades. `zone` is set only when every device of the cell has the same zone. Probe positions are rounded to 0.1 degree in the fixtures, sensors the same, WSPR to the centre of its 4-character locator. These are positions the adapters give; none is estimated.
- **Series.** One series per zone and Family that has an engine dark share. `points` is the Family dark share mean (unit `share`, certainty `inferred`, `sourceId` of the Family). `rawPoints` is null for every Family. A raw series of a storable witness would need a second unit in `WitnessSeries`; that is not needed now and is not proposed. `creditLine` and `ownerUrl` come from the registry. The REE credit line takes its date from `lastUpdate` in the fixture, via `creditLineFor`.
- **Neutral names.** `names.ts` holds one name per event id, for example "Iberian Peninsula, 28 April 2025". A test runs every name through the word rule of `design.md`.
- **Simulation provenance.** Both carriers. Source ids start with `simulation:`, built by prefixing the registry id in the descriptors the simulation passes to the engine, so the engine writes them into every Fact. Certainty is `inferred` for all of them. The `Certainty` type has no "simulated" value and the engine type cannot change, so the source id is what tells a simulation Fact from an engine Fact on a real witness. The Provenance_Check of `packages/catalog-types` enforces it on load, in both directions, so `buildBundle`, `main.ts` and the web all reject a mismatch.
- **Simulation devices.** Real counts come from the fixtures where a zone has them (probes in `fixtures/ripe-atlas/*`); other counts are written in the Scenario. Positions of simulated devices are the zone centre plus a seeded offset, rounded into cells, never a real position.
- **Simulation time zones.** `reference/zone-time-zones.json` has 9 European zones (ES, FR, HR, AL, BA, ME, PT, CZ, LT). The simulation needs at least 12, so the Scenario holds its own `zoneTimeZones`. A test checks that it agrees with the reference file wherever both have the zone.
- **Not in the scoreboard.** The Catalog_Builder never calls the validation code with the simulation. A test runs the scoreboard builder's input discovery and asserts that the simulation id is not in it.
- **Typecheck coverage.** `tsconfig.node.json` gets `scripts/build-catalog/**/*.ts` in `include`, so `npm run typecheck` covers the folder and no extra tsconfig is needed. Its `references` already hold the engine and adapters; `packages/catalog-types` is added if the type check needs it.
- **Entry fields change together.** `hoursAfterOnset` and `missingWitnesses` are added to `CatalogEntry`, to `checkEntry` in the validator, and to `test-catalog.ts` in one task, so no step leaves the web tests failing.

## Correctness Properties

All in `*.property.test.ts` with fast-check, next to the code.

### Property 1: Written bundles are valid and survive JSON

For any generated input, the `buildBundle` output passes `validateReplayBundle` and equals `JSON.parse(JSON.stringify(b))`. **Validates: Requirements 9.1**

### Property 2: Every bin has an entry

For any generated input, `results` and `hindsight` have an entry for every zone and bin, and `beaconCells` and `familyCounts` have one for every bin. **Validates: Requirements 9.2**

### Property 3: Same inputs, same bytes

Two calls with equal input give equal serialised bytes. **Validates: Requirements 5.1, 7.4, 9.3**

### Property 4: A simulation never claims to be measured

For any Scenario the generator accepts, `kind` is "simulation" and no Fact has certainty `measured`, `official` or `reference`. **Validates: Requirements 8.7, 8.8**

### Property 5: No raw value of a witness that may not be stored

For any fixture values, no raw value of IODA or RIPEstat occurs in the serialised bundle; the test builds with those fixtures present. **Validates: Requirements 4.3, 9.4**

### Property 6: Cells are at least 100 km and never a device

For any devices, every cell has `cellSizeKm` at least 100 and its centre differs from every device position. **Validates: Requirements 3.2**

### Property 7: The provenance check works in both directions

For any generated bundle, set to "recorded" with one Fact given a "simulation:" source id, or set to "simulation" with one Fact given a registry source id or the certainty `measured`, `official` or `reference`, `validateReplayBundle` returns `ok: false` with the path of that Fact. With every Fact in order it returns `ok: true`. It never throws for any JSON value. **Validates: Requirements 11.1, 11.2, 11.3, 11.4**

### Property 8: A missing witness is named, never invented

For any set of absent witnesses, `missingWitnesses` of the bundle holds exactly their ids, ascending, and the bundle has no series and no Fact of those witnesses. **Validates: Requirements 6.1, 6.2, 10.1**

## Testing Strategy

Properties use fast-check in `*.property.test.ts`. Example tests cover the hindsight flags, the missing zone time zone, the missing fixtures, the budget fallback, the unchanged summary of `runZoneWindow` with the two new options and its defaults, the validator checks for `missingWitnesses`, `hoursAfterOnset` and provenance, the Theatre line, the exclusion of the simulation from the scoreboard, and the web check, which renders the replay page and one theatre with jsdom from the built files. No test touches the network.

## Error handling

An engine error, a missing time zone, a failed validation or a file over budget at the longest bin stops the build with the file and the reason. Nothing is written in that case: the builder collects all files in memory, validates them, then writes.

## Changes outside the folder

The owner approved all four. Each type change goes with its validator check and its reader in one task. Code files are at most 150 lines; `validate.ts` and `types.ts` are near or over that already, so new checks go in new files and the existing files gain only call lines and fields.

1. **`missingWitnesses`.** `ReplayBundle` and `CatalogEntry` get the field (`types.ts`). A new `packages/catalog-types/src/lists.ts` holds the check (a list of non-empty strings), called from `validateReplayBundle` after `creditLines` and from `checkEntry`. The Theatre (`apps/web/src/theatre/Theatre.tsx`) shows one line, "Not in this replay: a, b", when the loaded bundle's list is not empty, read through `useBundle()`. The line is plain text and sits above the sheet. The Test_Bundle and `test-catalog.ts` carry an empty list.
2. **Provenance.** `packages/catalog-types/src/provenance.ts` exports `checkProvenance(bundle, kind): path | null`. It walks the bundle with an explicit stack, so deeply nested JSON cannot overflow the call stack. An object counts as a Fact when it has a `sourceId` list of strings and a `certainty` text. `validateReplayBundle` calls it last. `iberia-test-bundle.simulation.ts` maps the Test_Bundle through a small helper that prefixes every `sourceId` entry with `simulation:` and sets every Fact `certainty` to `inferred`; the series `certainty` too. Requirement 5.5 of `observatory-map` is amended: the validator also reads `sourceId` and `certainty` of any object that has both. Because the engine's `ZoneResult` has Facts nested in `witnesses`, `baselines` and intervals, the helper walks the whole object.
3. **`tsconfig.node.json` and `RunOptions`.** `include` gets `scripts/build-catalog/**/*.ts`. `RunOptions` gets `onBin?(bin, result)` and `bins?` (default `WINDOW_BINS`, 96). The `for` loop of `runZoneWindow` reads `options.bins ?? WINDOW_BINS` and calls `onBin` after each successful `updateZone`. A test runs one fixed zone window with no option and with `{ bins: 96, onBin: noop }` and asserts equal summaries, then asserts that `onBin` is called once per bin.
4. **`hoursAfterOnset`.** `CatalogEntry` gets the field, `checkEntry` checks that it is a finite number of at least 0, and `test-catalog.ts` sets it (3 for the recorded entry, 13 for the simulation entry). `index-file.ts` computes it from the bundle.

`apps/web/src/test-support/` is the only place of `apps/web` changed besides the Theatre line and the tests those need. Any other test that builds a `ReplayBundle` or a `CatalogEntry` by hand and fails the new check gets the new fields in the same task.
