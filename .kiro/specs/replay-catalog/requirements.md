# Requirements Document

## Introduction

`npm run build:catalog` turns each recorded event into a replay bundle and writes `catalog/<event>.json` and `catalog/index.json`. It also writes one simulation. Every file is exactly a `ReplayBundle` or a `CatalogIndex` of `packages/catalog-types`, and `apps/web` already plays them. Every statistical result comes out of the engine, through the detector run that `npm run validate` uses, with the settings file unchanged.

The owner approved four changes outside `scripts/build-catalog/`, so that the catalogue can say which witnesses are missing, can tell a simulation from a recording in every Fact, can say how far a recording reaches, and is type-checked. They are Requirements 10 to 13. Each one changes the type, the validator and the reader of the field together.

## Glossary

- **Catalog_Builder**: the script `scripts/build-catalog/main.ts`, run by `npm run build:catalog`. The only part that reads or writes files.
- **Bundle_Function**: the one exported function `buildBundle` that takes the observations of a window and returns a `ReplayBundle`. It reads no file and does not know where the observations came from.
- **Detector_Run**: `runZoneWindow` of `scripts/validate/detector-run.ts`, the loop that `npm run validate` uses to step the engine bin by bin.
- **Hindsight_Run**: `hindsightCurve` of the engine, run over the same window after every observation is in.
- **Replay_Bundle**, **Catalog_Index**, **Bundle_Validator**, **Fact**, **Beacon_Cell**, **Family_Counter**: as in `.kiro/specs/observatory-map/requirements.md`.
- **Recorded_Event**: an event of `reference/events.json`.
- **Storable_Witness**: a witness whose registry entry has `storable` true. IODA and RIPEstat are not storable.
- **Scenario**: the plain-data file in `scripts/build-catalog/scenario/` that describes the simulation.
- **Simulation_Bundle**: the Replay_Bundle with `kind` "simulation".
- **Simulated_Fact**: any Fact in a Simulation_Bundle.
- **Provenance_Check**: the file `packages/catalog-types/src/provenance.ts`, called by `validateReplayBundle`.
- **Theatre**: the replay page of `apps/web`, component `Theatre`.
- **Engine_Bin**: a 5-minute bin of the engine. A bundle bin is an Engine_Bin, or every k-th one when a bundle needs a longer bin.

## Requirements

### Requirement 1: One command writes the catalogue

**User Story:** As a maintainer, I want one command that rebuilds the catalogue, so that the committed files always come from the engine.

#### Acceptance Criteria

1. WHEN `npm run build:catalog` runs, THE Catalog_Builder SHALL write one `catalog/<event>.json` per Recorded_Event whose fixtures allow a bundle, one `catalog/simulation.json`, and `catalog/index.json`.
2. THE Catalog_Builder SHALL pass every file it writes through `validateReplayBundle` or `validateCatalogIndex` before writing it.
3. IF a file fails validation, THEN THE Catalog_Builder SHALL stop with the file name and the failing path and SHALL write no file.
4. IF a zone of a bundle has no entry in `reference/zone-time-zones.json`, THEN THE Catalog_Builder SHALL stop with the zone code in the message.
5. THE Catalog_Builder SHALL write only under `catalog/`.

### Requirement 2: Recorded bundles come from the engine

**User Story:** As a viewer, I want every figure in a replay to be an engine result, so that the replay shows what the detector said and nothing typed.

#### Acceptance Criteria

1. THE Bundle_Function SHALL obtain every `ZoneResult` of `results` by stepping the engine through the Detector_Run, with the committed settings and the attribution counts that `npm run validate` uses.
2. THE Bundle_Function SHALL obtain every `ZoneResult` of `hindsight` from the Hindsight_Run over the same observations.
3. THE Bundle_Function SHALL set `hindsight` true on every result of `hindsight` and false on every result of `results`.
4. THE Bundle_Function SHALL start the window 5 hours before the assumed onset and end it at the last Engine_Bin that the event's fixtures reach, at most 24 hours after the start. The fixtures of a Recorded_Event reach 3 hours after the onset, so a recorded bundle is 8 hours long.
5. THE Bundle_Function SHALL place the bins at an even spacing and give every zone a result at every bin.
6. WHERE a zone has no witness in a window, THE Bundle_Function SHALL keep the zone and take its results from the engine, which marks them "No witnesses here".
7. THE Catalog_Builder SHALL take `zoneTimeZones` from `reference/zone-time-zones.json`, `timeZone` and `verifiedAccount` (quote included) from `reference/onsets-verified.json`, and the affected zones from `reference/events.json`.
8. THE Catalog_Builder SHALL give each Recorded_Event a name made of a place and a date, without the words "blackout" and "power outage".

### Requirement 3: Counts and Beacon_Cells

**User Story:** As a viewer, I want the device counts and the lights on the map to be true counts, so that no point is invented.

#### Acceptance Criteria

1. THE Bundle_Function SHALL write, per bin and Family, the Facts "expected" and "silent" in `familyCounts` with certainty `measured`, and SHALL write null for a Fact it cannot count, never zero.
2. THE Bundle_Function SHALL write `beaconCells` as cells of 100 km or larger, with the cell centre as position, the cell id, the Family, the Zone when all devices of the cell share one, and the number of devices of the cell that are not silent in that bin.
3. IF the fixture of a Family holds no device position, THEN THE Bundle_Function SHALL write no cell for that Family.
4. THE Bundle_Function SHALL write no device identifier and no call sign anywhere in a bundle.

### Requirement 4: Witnesses that may not be stored

**User Story:** As the owner of the data terms, I want no payload of IODA or RIPEstat in a file, so that the repository respects the terms of those sources.

#### Acceptance Criteria

1. THE Bundle_Function SHALL set `rawPoints` to null for every series of a witness that is not a Storable_Witness, and SHALL give that series the credit line and the owner link of the registry.
2. THE Bundle_Function SHALL build the `points` of such a series from engine output only.
3. WHEN a test builds a bundle with IODA and RIPEstat fixtures present, THE test SHALL fail if a raw value of those fixtures occurs anywhere in the serialised bundle.

### Requirement 5: Same inputs, same bytes, within budget

**User Story:** As a maintainer, I want a reproducible catalogue that the interface accepts, so that a diff of `catalog/` means the inputs changed.

#### Acceptance Criteria

1. WHEN the Catalog_Builder runs twice on the same inputs, THE Catalog_Builder SHALL write the same bytes.
2. THE Catalog_Builder SHALL derive `generatedBy.generatedAt` from the inputs and not from the wall clock.
3. THE Catalog_Builder SHALL measure each file as the web build does, gzip level 9, and SHALL keep each file at or under 600 KB compressed.
4. IF a bundle exceeds 600 KB compressed, THEN THE Catalog_Builder SHALL rebuild it with a longer bin, state the bin length in the build log, and keep every zone.
5. IF a bundle still exceeds 600 KB at the longest allowed bin, THEN THE Catalog_Builder SHALL stop with the file name and the size.

### Requirement 6: Missing fixtures

**User Story:** As a contributor with a partial checkout, I want a bundle from the witnesses I have, so that the catalogue builds without the git-ignored fixtures.

#### Acceptance Criteria

1. WHILE fixtures of a witness are absent, THE Catalog_Builder SHALL build the bundle from the remaining witnesses and SHALL invent no value for the absent one.
2. WHILE fixtures of a witness are absent, THE Catalog_Builder SHALL write the registry ids of the missing witnesses, ascending, in `missingWitnesses` of the bundle and of its Catalog_Index entry, and SHALL print them per event.
3. IF a Recorded_Event has no fixture of any witness, THEN THE Catalog_Builder SHALL leave it out of the catalogue and print its id.

### Requirement 7: The reusable function

**User Story:** As the author of the live reading spec, I want observations in and a bundle out, so that I reuse the function unchanged.

#### Acceptance Criteria

1. THE Bundle_Function SHALL be one exported function that takes the observations, heartbeat reports, device positions, descriptors, settings, counts, event metadata and credit lines as arguments.
2. THE Bundle_Function SHALL read no file, no clock and no network.
3. THE Catalog_Builder and the simulation script SHALL both build their bundles by calling the Bundle_Function.
4. WHEN called twice with equal arguments, THE Bundle_Function SHALL return equal bundles.

### Requirement 8: The simulation

**User Story:** As a viewer, I want a replay of a made-up cascade, with the internet failing in one zone, so that I see the engine tell the two apart.

#### Acceptance Criteria

1. THE Scenario SHALL be plain data and SHALL describe at least 12 European zones, the device count per Family and zone, the minute each zone goes dark as a cascade from a first zone to its neighbours, the share of devices that fall silent per zone (below 1), the grid demand where the zone has a grid witness, and the recovery of zones, devices and demand over several hours.
2. THE Scenario SHALL use the real device count where a fixture has it, and a number written in the Scenario otherwise.
3. THE Scenario SHALL hold one zone in which the internet fails and the grid demand stays normal.
4. THE simulation script SHALL turn the Scenario into observations of the engine's common shapes with a seeded generator and SHALL pass them through the Bundle_Function with the committed settings.
5. THE Simulation_Bundle SHALL have `kind` "simulation" and a name that starts with "Simulation" and follows the word rule.
6. THE simulation script SHALL type no result: if the engine does not reach the level a reader would expect, THE Catalog_Builder SHALL print the zone, the expected level and the level reached, and SHALL leave the result as the engine gave it.
7. THE Simulated_Fact SHALL carry only source ids that start with "simulation:" and the certainty `inferred`, and no Simulated_Fact SHALL carry the certainty `measured`, `official` or `reference`. THE Bundle_Validator SHALL enforce this through the Provenance_Check (Requirement 11).
8. FOR ALL Scenarios the generator accepts, THE simulation script SHALL return a bundle with `kind` "simulation" and no Simulated_Fact that claims to be measured.
9. THE Simulation_Bundle SHALL reach 13 hours after the first zone goes dark, so that it shows the recovery.
10. THE Catalog_Builder SHALL keep the Simulation_Bundle out of the scoreboard and every validation figure, and a test SHALL assert it.

### Requirement 9: Contract tests

**User Story:** As a maintainer, I want properties that guard the contract, so that a change cannot break the interface silently.

#### Acceptance Criteria

1. FOR ALL bundles that the Catalog_Builder writes, THE bundle SHALL pass `validateReplayBundle` and SHALL equal `JSON.parse(JSON.stringify(bundle))`.
2. FOR ALL bundles that the Bundle_Function returns, `results`, `hindsight`, `beaconCells` and `familyCounts` SHALL hold an entry for every bin of `bins`, and `results` and `hindsight` for every zone.
3. FOR ALL bundles built from the same inputs twice, THE serialised bytes SHALL be equal.
4. FOR ALL bundles built with fixtures of a non-storable witness present, THE bundle SHALL hold no raw value of that witness.
5. WHEN `npm run build:catalog` has run, THE web check SHALL render the replay page and one theatre with jsdom from the built files, SHALL report what it saw, and SHALL show that the page lists every bundle of the index and that the theatre of each bundle loads.
6. THE last task SHALL run lint, typecheck, test, `npm run build:catalog` and the web build once.

### Requirement 10: A bundle says which witnesses are missing

**User Story:** As a viewer of a partial build, I want the replay to name the witnesses it lacks, so that an absent source is not read as a quiet one.

#### Acceptance Criteria

1. THE Catalog_Types package SHALL add `missingWitnesses: readonly string[]` to `ReplayBundle` and to `CatalogEntry`: registry ids, ascending, empty when none is missing.
2. THE Bundle_Validator SHALL reject a Replay_Bundle whose `missingWitnesses` is absent or is not a list of non-empty strings, and the Catalog_Index check SHALL do the same for an entry, each with the path of the field.
3. WHEN the `missingWitnesses` of the loaded bundle is not empty, THE Theatre SHALL show one line, "Not in this replay: " followed by the ids separated by commas, and WHEN it is empty THE Theatre SHALL show no such line.
4. THE Theatre line SHALL be text of the page and SHALL NOT be mixed into `creditLines`, into a series or into the `note` of a ZoneResult.
5. THE Test_Bundle and its simulation variant in `apps/web/src/test-support/`, and the test catalogue there, SHALL carry `missingWitnesses` as an empty list, so that every existing web test passes.

### Requirement 11: The validator checks the provenance of Facts

**User Story:** As a viewer, I want a simulation never to pass for a measurement, and a recording never to hold a simulated figure, so that the label on the page is true.

#### Acceptance Criteria

1. THE Provenance_Check SHALL read every object of a bundle that has a `sourceId` list and a `certainty` text, at any depth, without recursion, and SHALL read no other field.
2. WHEN the `kind` is "recorded", THE Provenance_Check SHALL reject any such object with a source id that starts with "simulation:".
3. WHEN the `kind` is "simulation", THE Provenance_Check SHALL reject any such object with a source id that does not start with "simulation:" or with a certainty other than `inferred`.
4. THE Provenance_Check SHALL return the path of the first failing field, for example `results.ES.1745836800.pOutage.sourceId[0]`, and SHALL NOT throw for any JSON value.
5. THE `validateReplayBundle` function SHALL call the Provenance_Check after the existing checks.
6. THE simulation test bundle `apps/web/src/test-support/iberia-test-bundle.simulation.ts` SHALL replace the Test_Bundle content with every source id prefixed "simulation:" and every certainty `inferred`, in Facts and in series, and SHALL pass `validateReplayBundle`.
7. THE `observatory-map` Requirement 5.5 SHALL be amended to state that the Bundle_Validator reads `sourceId` and `certainty` of any object of the bundle that has both, and no other nested content of a ZoneResult.
8. Every existing test of `apps/web` and `packages/catalog-types` SHALL pass.

### Requirement 12: An entry says how far the recording reaches

**User Story:** As a viewer choosing a replay, I want to know how many hours after the onset it runs, so that I do not look for a recovery that a recording does not hold.

#### Acceptance Criteria

1. THE Catalog_Types package SHALL add `hoursAfterOnset: number` to `CatalogEntry`: the hours from `assumedOnsetUtc` to the end of the last bin.
2. THE Catalog_Index check SHALL reject an entry whose `hoursAfterOnset` is absent, is not a finite number or is negative, with the path of the field.
3. THE Catalog_Builder SHALL compute the value from the bundle, and it SHALL come out as 3 for each Recorded_Event and 13 for the Simulation_Bundle.
4. THE test catalogue `apps/web/src/test-support/test-catalog.ts` SHALL carry the field, so that its entries pass the check.
5. THE type, the Catalog_Index check and the tests of `CatalogEntry` SHALL change in one task.

### Requirement 13: The new folder is type-checked, and the detector run takes two options

**User Story:** As a maintainer, I want the new scripts under the project's typecheck and the existing detector loop reusable, so that nothing is built beside the checks.

#### Acceptance Criteria

1. THE file `tsconfig.node.json` SHALL list `scripts/build-catalog/**/*.ts` in `include`, so that `npm run typecheck` covers the folder.
2. THE `RunOptions` of `scripts/validate/detector-run.ts` SHALL add the optional `onBin(bin, result)` and `bins`, with the default 96 for `bins`.
3. WHERE neither option is set, `runZoneWindow` SHALL return the same summary as before, and a test SHALL assert it on a fixed input.
4. THE change SHALL leave `reference/`, `validation/` and `npm run validate` untouched.
