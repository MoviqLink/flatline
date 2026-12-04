# Requirements Document

## Introduction

The observatory map is the interface of Flatline: a night map where the light is the data, a replay theatre for recorded events, and the pages that make every figure checkable. It lives in `apps/web` and is a static site in this spec. It reads replay bundles (`catalog/`) and the scoreboard (`validation/scoreboard.json`) and computes nothing statistical: every probability, share, level, kind and label comes from the engine output stored in the bundle.

This spec covers five pages (`/`, `/replay`, `/replay/<event>`, `/scoreboard`, `/sources`), the map, the beacon view, the replay theatre, the figure component and the tests of those parts. It excludes the Worker, the live feed, `/lite`, the sentinel page and the simulations themselves. This version makes no request to any third party: every figure is read from files served by its own origin.

Three inputs do not exist yet. The `ReplayBundle` type, the `CatalogIndex` type and the bundles come from the later spec `replay-catalog`. `validation/scoreboard.json` comes from the `detection-engine` spec. This spec therefore states what the interface needs, and `replay-catalog` must produce exactly those shapes. The detection-engine types `ZoneResult`, `Fact` and `Headline` are read, not changed. The types shared with the replay catalogue live in `packages/catalog-types`.

Binding sources: the steering files `design`, `data-truth`, `science`, `privacy`, `tech`, `structure` and `product`; `docs/SOURCES.md`; `reference/onsets-verified.json`, `reference/events.json` and `reference/iberia-witnesses.json`.

## Glossary

- **Observatory_App**: the web application in `apps/web` that this spec describes.
- **Router**: the small client-side router of the Observatory_App. It owns the five paths and nothing else.
- **Figure**: any number shown to a user together with its unit, source, observation time and certainty label.
- **Figure_Component**: the single React component that renders every Figure.
- **Certainty_Label**: one of `official`, `measured`, `inferred`, `reference`, as defined in the `data-truth` steering.
- **Fact**: the object `{ value, unit, sourceId, observedAt, retrievedAt, certainty }` of the `data-truth` steering. The scoreboard variant carries ISO 8601 strings in `observedAt` and `retrievedAt`.
- **ZoneResult**: the per-zone, per-bin output of the engine, as typed in `.kiro/specs/detection-engine/design.md`.
- **Zone**: a country or region identified by ISO 3166-1 alpha-2 code or the source's own region code.
- **Level**: `none`, `watch` or `confirmed`. Only `confirmed` is an alert.
- **Level_Word**: the word shown for a Level: "Quiet" for `none`, "Watch" for `watch`, "Confirmed" for `confirmed`.
- **Kind_Label**: the string `ZoneResult.kindLabel` produced by the engine, shown exactly as given. The words "power outage" and "blackout" occur in a Kind_Label only when the kind is electrical.
- **Recovering**: the state of an open episode whose fused dark share has fallen below half of its peak, as `ZoneResult.episode.recovering`.
- **Provisional**: the state of a ZoneResult inside the late window, as `ZoneResult.provisional`.
- **Hindsight_Curve**: the series of ZoneResults with `hindsight` true, recomputed after every late observation is in. It never replaces the real-time series.
- **Lit_Share**: `1 - fusedDarkShare.value` of a ZoneResult, a number between 0 and 1.
- **Replay_Bundle**: one JSON file holding one event: its Zones, `zoneTimeZones`, its Bins, one ZoneResult per Zone and Bin, the Hindsight_Curve per Zone, the Series of each Family, the Beacon_Cells per Family and Bin, the Family_Counter Facts, the credit lines, the Verified_Account and the `kind` "recorded" or "simulation".
- **Zone_Time_Zones**: the Replay_Bundle field `zoneTimeZones`, which holds one IANA time zone name per Zone.
- **Catalog_Index**: `catalog/index.json`, the list of events with the data needed for one catalogue row each.
- **Catalog_Types**: the package `packages/catalog-types`, which holds the types of the Replay_Bundle, the Catalog_Index and the Scoreboard headline.
- **Bundle_Validator**: the function `validateReplayBundle` of the Catalog_Types package, which checks the envelope of a Replay_Bundle and the fields the interface reads. The Observatory_App imports and runs it; it does not define it.
- **Scoreboard_File**: `validation/scoreboard.json`, whose top-level `headline` object holds the figures read first.
- **Witness_Registry**: the typed registry of the `witness-adapters` spec that holds, per witness, the credit line, the owner link and the family.
- **Family**: a group of witnesses of one kind, such as `ripe-atlas-probes`.
- **Series**: an ordered list of points over the Bins in which a point value may be null, with its source, retrieval time and Certainty_Label stated once for the whole Series.
- **Beacon_Cell**: a count of devices of one Family in one grid cell and one Bin, with its `family`, its `cellSizeKm` and the `lat` and `lon` of the centre of the cell. The centre is never the position of a device.
- **Family_Counter**: a Figure above the map that states, for one Family and one Bin, the devices expected and the devices silent, taken from two Facts of the Replay_Bundle.
- **Covered_Zone**: a Zone that has an entry in the loaded Replay_Bundle.
- **Bare_Land**: a country shape that is not a Covered_Zone. It has no fill, no outline and no name.
- **Hatch**: the `--stale` hatch pattern, generated in code. It marks one thing only: a Covered_Zone with no usable witness in the current Bin.
- **Hatched_Zone**: a Covered_Zone whose ZoneResult for the current Bin has an empty `witnesses.used` or a `note` that is not null, or that has no ZoneResult for the current Bin.
- **Theatre**: the page `/replay/<event>`.
- **Rail**: the left list of Zones. It is the accessible equivalent of the map.
- **Time_Bar**: the bottom bar. A scrubber in the Theatre.
- **Bin**: one time step of the Replay_Bundle, in UTC epoch seconds. The Bin list and the Bin length come from the Replay_Bundle, and the Observatory_App assumes neither.
- **Play_Rate**: the setting that sets the time between two steps of playback.
- **Settings_Module**: the one module `apps/web/src/settings.ts`, which holds each fixed number of the Observatory_App (the Play_Rate, the maximum bundle size and the minimum visible width of the Map) once and in no other place.
- **Verified_Onset**: `verifiedOnsetUtc` of `reference/onsets-verified.json`. It is null for events with verdict `no-precise-source`; then `assumedOnsetUtc` is used and labelled "Assumed onset".
- **Verified_Account**: the reference record of one event: `verdict`, `sourceGrade`, `sourceUrl` and `quote` from `reference/onsets-verified.json`. It is shown apart from engine output and has Certainty_Label `reference`.
- **Engine_Reading**: what the engine could tell from the witnesses: Level, Kind_Label, attribution and the witness list of the selected Zone and Bin.
- **Simulation_Label**: the fixed text "Simulation. Not a real event."
- **Cinema_Class**: a CSS class set on the page root when the URL has `?cinema=1`. It holds no state of its own.
- **Verbatim_Marker**: the attribute `data-verbatim` with value `kind-label` on a rendered Kind_Label and `quote` on a rendered quote of a source.
- **Dev_Build**: a build with `import.meta.env.DEV` true. **Production_Build**: any other build.
- **Test_Bundle**: a hand-written Replay_Bundle of at most 100 Bins of 5 minutes, built from the Iberian figures in `reference/`, kept under test folders, marked "test data" and excluded from the build. It stands in until a bundle produced by the engine replaces it.
- **Manual_Checklist**: the file `.kiro/specs/observatory-map/manual-checklist.md`, which lists the checks that only a browser can make.

## Requirements

### Requirement 1: One component renders every figure

**User Story:** As a reader, I want every number to carry its source, time and certainty, so that I can check any figure I see.

#### Acceptance Criteria

1. THE Figure_Component SHALL render, for each Figure, the value, the unit, a source chip, the observation time in UTC and the Certainty_Label.
2. THE Observatory_App SHALL render every number that the user sees through the Figure_Component, except axis tick labels and the numerals of a clock or a date.
3. THE Figure_Component SHALL render the source chip as text built from the `sourceId` entries and the credit lines of the Witness_Registry, without a logo.
4. THE Figure_Component SHALL render values in IBM Plex Mono with tabular figures.
5. IF a Dev_Build renders a Figure with an empty `sourceId`, a missing `certainty` or a `certainty` outside the four Certainty_Labels, THEN THE Figure_Component SHALL throw an error that names the missing field.
6. IF a Production_Build renders a Figure with an empty `sourceId`, a missing `certainty` or an unknown `certainty`, THEN THE Figure_Component SHALL render the text "Figure withheld: source missing" in place of the value and SHALL log the error to the console.
7. THE Figure_Component SHALL receive the build mode as an injected parameter, so that a test can run the Dev_Build branch and the Production_Build branch in one test run.
8. WHEN a Fact has `observedAt` as an ISO 8601 string or as UTC epoch seconds, THE Figure_Component SHALL render the same instant for both forms.
9. WHEN a Figure comes from a ZoneResult whose `provisional` is true, THE Figure_Component SHALL add the word "provisional" next to the Certainty_Label.
10. WHEN a Figure comes from a ZoneResult whose `hindsight` is true, THE Figure_Component SHALL add the word "hindsight" next to the Certainty_Label.
11. THE Observatory_App SHALL take every figure in copy from a Replay_Bundle, the Catalog_Index, the Scoreboard_File or the Witness_Registry, and SHALL contain no figure typed into a component or a string.

### Requirement 2: Pages and routing

**User Story:** As a visitor, I want five clear pages, so that I can reach the map, the replays, the scoreboard and the sources.

#### Acceptance Criteria

1. THE Router SHALL serve the paths `/`, `/replay`, `/replay/<event>`, `/scoreboard` and `/sources`.
2. WHEN the user follows an internal link, THE Router SHALL change the view without a full page load and SHALL update the browser history.
3. WHEN the user opens the browser back or forward control, THE Router SHALL show the view of the matching history entry.
4. IF the path matches no route, THEN THE Router SHALL show a page that states "Page not found" and links to `/` and `/replay`.
5. IF the path is `/replay/<event>` and the Catalog_Index has no entry with that id, THEN THE Router SHALL show a page that states "No replay with this id" and links to `/replay`.
6. THE Observatory_App SHALL show on every page a navigation with a menu that links to Home, Incidents, Power grid, Devices, Territorial monitor, Past blackouts, Accuracy, Radio, API and agents and Text version, in three groups, each reachable by keyboard.
7. THE Observatory_App SHALL hold application state in React state and context and SHALL use no state library, no CSS framework and no framework beyond React.
8. WHEN `npm run build` completes, THE build SHALL write a file `404.html` whose content equals `index.html`, so that a static host opens `/replay/<event>` directly.
9. THE Router SHALL also serve `/incidencias`, `/grid`, `/grid/<zone>`, `/devices`, `/history`, `/history/<event>`, `/monitor`, `/mapa/<zone>`, `/satelite`, `/radio`, `/agents`, `/contacto` and `/privacidad`, with `<zone>` two letters, and SHALL lead the old addresses `/replay` and `/replay/<event>` to `/history` and `/history/<event>`.
10. WHEN the path is `/mapa/<zone>` and the local monitor does not answer `/monitor/v1/status.json` with a non-empty list of country codes, THE Observatory_App SHALL replace the address with `/grid/<zone>` for the zone the address asked for, or `ES` when it asked for none, without adding an entry to the history.
11. WHILE the answer of the local monitor is not known, THE Observatory_App SHALL show the text "Loading territorial data…" on that page, and WHEN the monitor does not answer it SHALL print no other text in its place.
12. WHEN the local monitor answers with a non-empty list of country codes, THE Observatory_App SHALL show the monitor on that page and SHALL NOT change the address.
13. THE Observatory_App SHALL write its pages in English and hold their Spanish in the tables of `apps/web/src/i18n`, one table per area, and SHALL show a selector with the options EN and ES in the top bar.
14. THE Observatory_App SHALL show English until the visitor picks a language, SHALL keep the choice in the browser storage under `flatline.language`, SHALL set the `lang` attribute of the page to the language shown, and SHALL stay usable when the storage is not available.
15. WHEN the path is `/incidencias`, THE Observatory_App SHALL draw the live map of the monitored countries, with a legend of the four states "Stable", "Watch", "Confirmed" and "No reading".
16. WHEN the path is `/grid`, THE Observatory_App SHALL list the countries of the watch list in alphabetical order of the language shown, with a search box that matches the name without accents or the two-letter code, and with the level of each country, or "No reading" when the reading is stale.
17. WHEN the path is `/grid/<zone>`, THE Observatory_App SHALL show the page of that country with two sections in this order: the power grid, and the Flatline node network, and a link back to `/grid`.
18. WHERE the live reading holds a night picture of the country, THE Observatory_App SHALL show it in the node network section of the page of that country, with the product date in UTC, the text that the time of the pass is unavailable and the text that cloud and moonlight make the power status inconclusive, and SHALL label a picture three UTC days old or more "Older archive image".
19. WHERE the live reading holds no night picture of the country, THE Observatory_App SHALL show the text "No night image is available for this area." and no placeholder picture.
20. WHEN the path is `/satelite`, THE Observatory_App SHALL show the night observatory, with or without the local monitor, as the view that `/monitor?vista=satelite` shows, SHALL NOT change the address, and SHALL take the country from the query `pais`, with `ES` when it is missing or is not a monitored country.
21. THE night observatory SHALL show the latest night picture of the country from `/live/satellite/index.json` beside a reference picture from `/observatory/<zone>.png`, each under a title and with its dates in UTC, the reference with the three nights whose per-pixel median it is, as listed in `/observatory/index.json`.
22. WHERE the live reading holds no night picture of the country, THE night observatory SHALL show the text "The live reading has no night image for {country}." and the reference alone, and WHERE the reference is not available it SHALL show the text "The reference image for {country} is unavailable." and no placeholder picture.
23. THE night observatory SHALL show the credit line of the satellite imagery exactly as written in `docs/SOURCES.md`, a link to the credits, and the text that these images alone cannot confirm a loss of electricity.
24. WHEN the local monitor does not answer for the country on the map of the devices page, THE Observatory_App SHALL open the map on "Aggregate areas" and SHALL NOT offer the "Probe inventory" button, and WHEN the local monitor answers it SHALL open the map on "Probe inventory" with the three buttons.
25. THE footer SHALL print "Flatline · MIT licence", with its Spanish "Flatline · Licencia MIT" in `apps/web/src/i18n/site-information.es.ts`, and the links Credits, Contact and Privacy.
26. WHEN the path is `/monitor`, THE Observatory_App SHALL show the territorial monitor page with a country picker and two views, "Territorial mesh" and "Night observatory", SHALL NOT change the address, SHALL take the country from the query `pais`, with `ES` when it is missing or is not a monitored country, and SHALL show the night observatory when the query `vista` is `satelite` and the mesh otherwise.
27. WHEN the territorial mesh view is shown, THE Observatory_App SHALL open the map of the chosen country on the device mesh from the published country inventories, with the archive cut-off in UTC.
28. WHEN the path is `/devices` and the world view is shown, THE Observatory_App SHALL mark the countries that have a published device inventory, taken from `territory/v1/index.json`, which the build writes from the files under `territory/v1/countries/` with the number of probes, stations and sensors of each country.

### Requirement 3: The home page without a live feed

**User Story:** As a visitor, I want the home page to tell me honestly that no live feed exists yet, so that I never read an empty map as a quiet world.

#### Acceptance Criteria

1. WHEN the path is `/`, THE Observatory_App SHALL show the map, the text "Live feed not connected in this build" and a sentence that states why no zone is drawn.
2. WHEN the path is `/`, THE Observatory_App SHALL show a link to `/replay` with the text "Replay a recorded event".
3. WHILE the live feed is not connected, THE Observatory_App SHALL draw every country shape as Bare_Land and SHALL show no "All quiet" text.
4. WHILE the live feed is not connected, THE Observatory_App SHALL show no Level, no probability and no Family_Counter for a live state.
5. THE Observatory_App SHALL present the home page as a finished page, with the map, the text of criterion 1 and the replay link visible without scrolling on a 1440-wide desktop and on a 390-wide phone, a check that the Manual_Checklist holds.

### Requirement 4: The replay catalogue

**User Story:** As a visitor, I want a list of the recorded events, so that I can pick one to replay.

#### Acceptance Criteria

1. WHEN the path is `/replay`, THE Observatory_App SHALL read `catalog/index.json` and show one row per event.
2. THE Observatory_App SHALL show in each catalogue row the event name, the affected Zones, the onset in UTC with the local time of the Zone_Time_Zones entry of the first affected Zone beside it, the verdict of the Verified_Account and the Certainty_Label `reference`.
3. WHERE an event in the Catalog_Index has `kind` "simulation", THE Observatory_App SHALL show the Simulation_Label in its row.
4. WHEN the user activates a catalogue row, THE Router SHALL open `/replay/<event>` for that event.
5. IF `catalog/index.json` cannot be read or fails its validation, THEN THE Observatory_App SHALL show the text "Replay catalogue unavailable" with the failure reason and SHALL keep the navigation working.
6. IF `catalog/index.json` is absent or lists zero events, THEN THE Observatory_App SHALL show the text "No replay has been built yet", in plain words, in a form that is neither an error nor a quiet map.
7. THE Observatory_App SHALL show no count of replays on any page.
8. WHEN the path is `/history`, THE Observatory_App SHALL list every event of the Catalog_Index with its record.
9. WHEN the path is `/history/<event>` and the replay of that event is listed in `/repeticiones/index.json`, THE Observatory_App SHALL show that replay as a page of its own, `/repeticiones/<event>.html`, in the language shown, with its map, its instruments and its time line moving together, and a link to the technical replay and event record at the same path with `?vista=tecnica`.

### Requirement 5: Shared contract with `replay-catalog`

**User Story:** As the author of `replay-catalog`, I want the exact types the interface reads, so that the bundles I generate load without adapters.

#### Acceptance Criteria

1. THE Catalog_Types package SHALL hold the types `ReplayBundle`, `CatalogIndex` and the Scoreboard `headline`, and both `apps/web` and the `replay-catalog` generator SHALL import them from there.
2. THE ReplayBundle type SHALL hold: `id`, `kind` ("recorded" or "simulation"), `name`, the Zone list with ISO codes, `zoneTimeZones`, the Bin list, one ZoneResult per Zone and Bin, the Hindsight_Curve per Zone, the Series of each Family, the Beacon_Cells per Family and Bin, the two Family_Counter Facts (devices expected and devices silent) per Family and Bin, the credit lines, `missingWitnesses` (registry ids of the witnesses absent from the build), the Verified_Account and the Verified_Onset.
3. THE CatalogIndex type SHALL hold, per event: `id`, `name`, `kind`, the Zone codes, `zoneTimeZones`, the bundle path, the onset fields, `missingWitnesses`, `hoursAfterOnset` (hours from the assumed onset to the end of the last bin) and the verdict of the Verified_Account.
4. THE Observatory_App SHALL run the Bundle_Validator on every loaded Replay_Bundle, and the Catalog_Index check on every loaded Catalog_Index, before use.
5. THE Bundle_Validator SHALL check the envelope of the Replay_Bundle, the fields the interface reads and `missingWitnesses`, and SHALL read `sourceId` and `certainty` of every object of the bundle that has both: in a bundle of `kind` "recorded" no source id starts with "simulation:", and in a bundle of `kind` "simulation" every source id starts with "simulation:" and every such certainty is `inferred`. THE Bundle_Validator SHALL NOT check any other nested content of a ZoneResult.
6. THE Bundle_Validator SHALL reject a Replay_Bundle that lacks a `zoneTimeZones` entry for any Zone, or whose entry is not an IANA time zone name.
7. THE Bundle_Validator SHALL reject a Beacon_Cell that has no `family`, or whose `cellSizeKm` is smaller than 100.
8. THE Bundle_Validator SHALL reject a Replay_Bundle or a Catalog_Index entry whose `name` contains "blackout" or "power outage" in any letter case.
9. THE Bundle_Validator SHALL return the path of the first failing field and SHALL NOT throw for any JSON value, including `null`, a number, a string, an array and a deeply nested object.
10. IF a Replay_Bundle fails validation, THEN THE Observatory_App SHALL show the text "This replay file is not valid" with the path of the first failing field and SHALL draw no map.
11. THE Observatory_App SHALL use the `ZoneResult` and `Fact` types of the engine unchanged and SHALL import them as types only.
12. THE Observatory_App SHALL store no payload of IODA or RIPEstat in any bundle, catalog or build output.
13. THE build SHALL print the compressed size of each bundle and fail when a bundle exceeds the maximum bundle size of the Settings_Module, which is 600 KB compressed.
14. THE Observatory_App SHALL take the Bin list and the Bin length from the Replay_Bundle and SHALL assume neither a number of Bins nor a Bin length.

### Requirement 6: The night map

**User Story:** As a visitor, I want a map of the world at night, so that a lit zone means witnesses are reporting and a dark zone means they are not.

#### Acceptance Criteria

1. THE Map SHALL use MapLibre GL JS with a style defined in code that holds a `--night` background and one GeoJSON source of country shapes.
2. THE Map SHALL load no tile, no glyph, no sprite and no font from any server, and SHALL make no request to an origin other than its own.
3. THE build SHALL convert the `world-atlas` country shapes into one static file keyed by ISO 3166-1 alpha-2 code, simplified so that the file is under 400 KB.
4. IF a `world-atlas` shape has no ISO 3166-1 alpha-2 code, THEN THE build SHALL list the shape in the build log and SHALL leave it out of the file.
5. WHEN the viewport is 900 px wide or wider, THE Map SHALL use the globe projection of the map library.
6. WHEN the viewport is narrower than 900 px, THE Map SHALL use the flat projection.
7. THE Map SHALL set its maximum zoom from the minimum visible width of the Settings_Module, which is 3,000 km at the equator on a 1440 px wide window.
8. THE Map SHALL show Zone names as HTML elements and SHALL NOT use map glyph labels.
9. THE Map SHALL load as a separate chunk that the Rail, the navigation and the text content do not wait for.
10. IF the Map cannot be created, THEN THE Observatory_App SHALL show the text "Map unavailable in this browser" and SHALL keep the Rail, the panel and the Time_Bar working.
11. THE Observatory_App SHALL show "Made with Natural Earth" as a credit line on every page that shows the Map.

### Requirement 7: Zone rendering

**User Story:** As a reader, I want light, outline and hatch to carry the state of each zone, so that state is never carried by colour alone.

#### Acceptance Criteria

1. THE Map SHALL draw every Covered_Zone that has a country shape with a `--hairline` outline and its name as an HTML element.
2. THE Map SHALL draw a Bare_Land shape with no fill, no outline and no name.
3. WHILE the Level of a Covered_Zone that is not a Hatched_Zone is `none` or `watch`, THE Map SHALL fill it with `--light` at an opacity of 0.15 + 0.85 × Lit_Share.
4. WHILE the Level of a Covered_Zone is `confirmed`, THE Map SHALL draw it with no fill.
5. FOR ALL Lit_Share values a and b between 0 and 1 with a not greater than b, THE fill opacity function SHALL return, at Level `none` or `watch`, a value within 0.15 and 1 inclusive that is not greater for a than for b, and SHALL return no fill at Level `confirmed`.
6. WHILE the Level of a Covered_Zone is `confirmed`, THE Map SHALL draw its outline solid in `--confirmed`.
7. WHILE the Level of a Covered_Zone is `watch`, THE Map SHALL draw its outline dashed in `--watch`.
8. WHILE a Covered_Zone is a Hatched_Zone, THE Map SHALL draw it with the Hatch, no fill and its hairline outline, and SHALL carry no Level forward from an earlier Bin.
9. THE Map SHALL use the Hatch for no state other than a Hatched_Zone.
10. THE Observatory_App SHALL show one legend line with the text "Zones with no outline are not in this replay" wherever the Map shows a replay.
11. THE Rail SHALL give the Level_Word of each Covered_Zone as text, and the words "No data" or "No witnesses here" for each Hatched_Zone, so that Watch, Confirmed and no-data states are each readable without colour or outline.
12. WHEN the user selects a Zone on the Map or in the Rail, THE Observatory_App SHALL select the same Zone in both and SHALL open the right panel.
13. WHEN the selected Bin changes, THE Map SHALL update the fill, outline and Hatch of every Zone once, with a transition of at most 200 ms.
14. THE Map SHALL draw a Zone from the ZoneResult of the real-time series and SHALL NOT draw it from the Hindsight_Curve.
15. IF a Zone of the Replay_Bundle has no shape in the country shapes file, THEN THE Observatory_App SHALL list it in the Rail only and SHALL state "Not drawn on the map: no shape" in its Rail row and in its panel.

### Requirement 8: Beacon view

**User Story:** As a reader, I want to see the witness devices as points of light, so that I can see the lights go out where the devices fall silent.

#### Acceptance Criteria

1. WHERE the beacon view is on, THE Map SHALL draw one point of light per Beacon_Cell of the Replay_Bundle for the current Bin, in one layer per Family, at the centre of the cell.
2. THE Observatory_App SHALL provide one switch per Family that turns its layer on and off, operable by keyboard.
3. THE Map SHALL draw exactly the Beacon_Cells that pass the Bundle_Validator and SHALL invent no cell, no point and no count.
4. THE Map SHALL draw cells of 100 km or larger only.
5. THE Observatory_App SHALL show above the Map one Family_Counter per Family for the current Bin, rendered through the Figure_Component, in the form "6,294 expected, 812 silent".
6. IF the Replay_Bundle has no Fact for a Family_Counter part in the current Bin, THEN THE Observatory_App SHALL leave that part out and SHALL NOT draw a zero in its place.
7. THE Observatory_App SHALL NOT use the word "connected" in a Family_Counter.
8. THE Observatory_App SHALL take each Family_Counter from the two Facts of the bundle and SHALL NOT sum the visible cells to obtain it.
9. WHEN the Time_Bar moves to a Bin in which the devices of a Zone have fallen silent, THE Map SHALL fade the points of that Zone to the new count once, in 200 ms or less, with no loop.
10. THE Observatory_App SHALL show no device identifier and no call sign.
11. WHEN the path is `/devices`, THE Observatory_App SHALL list the devices family by family, each with the number listed, the number reporting now and the number silent, and a map of the devices at the places their networks publish.

### Requirement 9: The left rail

**User Story:** As a keyboard user or a screen-reader user, I want a list of zones that holds what the map shows, so that I do not need the map.

#### Acceptance Criteria

1. THE Rail SHALL list every Zone of the Replay_Bundle, ordering the Zones that are not Hatched_Zones by Level (`confirmed`, `watch`, `none`), then by descending probability of an outage, then by Zone code, and placing every Hatched_Zone after them in order of Zone code.
2. FOR ALL permutations of the input list of Zones, THE Rail SHALL produce the same order.
3. THE Rail SHALL show for each Zone that is not a Hatched_Zone: the Zone name, the Level_Word, the probability of an outage as a Figure without an interval, and a trace of the last six hours.
4. THE Rail SHALL draw the trace from the probability series of the real-time ZoneResults and SHALL draw only the Bins that exist when the Replay_Bundle holds fewer than six hours before the current Bin.
5. THE Rail SHALL show for each Hatched_Zone the Zone name and the text "No witnesses here" when its `note` has that text, and the text "No data" otherwise, and SHALL show no Level_Word, no probability and no trace for it.
6. WHILE the ZoneResult of a Zone has `provisional` true, THE Rail SHALL show the tag "Provisional" in the row of that Zone.
7. WHILE the ZoneResult of a Zone has `episode.recovering` true, THE Rail SHALL show the tag "Recovering" in the row of that Zone.
8. THE Rail SHALL render before the Map chunk has loaded and SHALL be usable when the Map fails to load.
9. WHEN the user presses the arrow keys in the Rail, THE Rail SHALL move the focus between rows, and WHEN the user presses Enter, THE Rail SHALL select the focused Zone.
10. THE Rail SHALL give each trace a text summary that states the first value, the last value and the lowest value of the Bins drawn.
11. WHEN the selected Bin changes, THE Rail SHALL re-order its rows once per change and SHALL NOT animate the re-ordering.

### Requirement 10: The time bar and playback

**User Story:** As a viewer of a replay, I want to scrub through the event and see the verified onset, so that I can follow what happened.

#### Acceptance Criteria

1. WHILE the page is `/replay/<event>`, THE Time_Bar SHALL be a scrubber that spans the first Bin to the last Bin of the Replay_Bundle.
2. THE Time_Bar SHALL mark the Verified_Onset on the scrubber with the label "Verified onset" and its time in UTC with the local time of the Zone_Time_Zones entry of the selected Zone beside it.
3. WHEN no Zone is selected, THE Time_Bar SHALL use the Zone_Time_Zones entry of the first Zone of the Rail order for every local time it shows.
4. IF the Verified_Onset is null, THEN THE Time_Bar SHALL mark `assumedOnsetUtc` and label it "Assumed onset".
5. WHERE the verdict of the event is `differs`, THE Time_Bar SHALL mark both the Verified_Onset and `assumedOnsetUtc`, each with its label and its time.
6. FOR ALL Bin counts from 1 to 500 and all track widths, including widths that are not a multiple of the Bin count minus one and Bins of uneven width, converting the position of Bin i with the function the Time_Bar uses and converting that position back with the function the Time_Bar uses SHALL return i, with positions not rounded to whole pixels. FOR ALL Bin counts and track widths, with positions rounded to whole pixels, the function from position to Bin SHALL never return an earlier Bin for a greater position, and SHALL return every Bin at least once when the track is at least as many pixels wide as there are Bins.
7. THE Time_Bar SHALL provide Play as one toggle control that starts playback when it is off and stops playback when it is on.
8. WHILE Play is on, THE Time_Bar SHALL advance one Bin per step at the interval of the Play_Rate.
9. WHEN Play is on and the last Bin is reached, THE Time_Bar SHALL stop playback and turn Play off.
10. THE Time_Bar SHALL NOT start playback without a user action and SHALL NOT loop.
11. WHEN the user turns Play on at the last Bin, THE Time_Bar SHALL stay at the last Bin and SHALL NOT restart from the first Bin.
12. WHEN the user presses the left arrow or the right arrow while the scrubber has focus, THE Time_Bar SHALL move exactly one Bin earlier or one Bin later, whatever the width of the track.
13. WHEN the user presses Home or End while the scrubber has focus, THE Time_Bar SHALL move to the first Bin or the last Bin.
14. THE Time_Bar SHALL show the current Bin as a UTC time and the local time with the name of the IANA zone used.
15. WHILE any ZoneResult of the current Bin has `provisional` true, THE Time_Bar SHALL show the tag "Provisional".
16. THE Time_Bar SHALL expose the scrubber as a slider with an accessible name, the current value as text and the minimum and maximum.
17. WHEN the path is `/`, THE Time_Bar SHALL show the text "Live feed not connected in this build" in place of a scrubber.

### Requirement 11: The right panel and the charts

**User Story:** As a reader, I want one panel with the headline, the fused trace and one chart per witness family on a shared axis, so that I can see which witnesses fell silent and when.

#### Acceptance Criteria

1. WHEN a Zone is selected in the Theatre, THE Observatory_App SHALL show a right panel with, in this order: the headline, the fused trace, one chart per Family, the attribution, the credit lines.
2. THE panel SHALL show as headline the Zone name at 20 px, the Level_Word, the Kind_Label when it is not null, and one headline figure at 32 px that is the probability of an outage, without an interval.
3. THE panel SHALL show under the headline one sentence of the form of the example in the `design` steering: the Kind_Label and the Level_Word, the probability, the fused dark share with its interval, and the number of independent blocks, each number as a Figure.
4. WHILE the episode of the selected Zone is open, THE panel SHALL show the text "Open since" with the start time in UTC and the local time of the Zone.
5. THE panel SHALL draw the fused trace as one line of the fused dark share with its interval over the Bins, in `--confirmed` while the Level is `confirmed` and in `--light` at every other Level.
6. THE panel SHALL draw, for every Family, a chart of the dark share of that Family over the Bins from the Series of the Replay_Bundle, with Certainty_Label `inferred`.
7. THE panel SHALL draw each chart as hand-written SVG, with no chart library, on one time axis shared by the fused trace and all Family charts.
8. WHERE the Replay_Bundle holds the raw series of a Family, THE panel SHALL draw it in that chart with its credit line.
9. WHERE the Replay_Bundle does not hold the raw series of a Family, THE panel SHALL show one line "Raw series not stored here" with the credit line of the Family and a link to the owner of the source.
10. THE panel SHALL mark the current Bin on every chart with a vertical line.
11. THE panel SHALL mark the Verified_Onset, or the assumed onset where the Verified_Onset is null, on every chart.
12. THE panel SHALL give every chart a text summary that states the Family, the unit, the first value, the lowest value with its time, and the last value, ignoring null points, and the text "No values" when every point is null.
13. THE panel SHALL render every value in a chart summary through the Figure_Component.
14. WHERE the user switches the fused trace to the Hindsight_Curve, THE panel SHALL label the trace "Hindsight" and SHALL keep the real-time trace available beside it.
15. THE panel SHALL NOT replace the real-time trace with the Hindsight_Curve.
16. WHEN a Bin has no result in the Hindsight_Curve, THE panel SHALL leave a gap at that Bin and SHALL show the text "No hindsight result for this bin" while that Bin is current.
17. WHILE the current Bin of the selected Zone has `provisional` true, THE panel SHALL label every figure of that Bin "provisional" and SHALL state that it may change as late data arrive.
18. WHILE the selected Zone has `episode.recovering` true, THE panel SHALL show the word "Recovering" beside the Level_Word.
19. WHEN a Zone has no magnitude (`magnitude` null), THE panel SHALL show the words "Magnitude not available" and, when `magnitudeMissingReason` is not null, that reason exactly as the engine gives it, and no magnitude figure.
20. WHEN a magnitude is shown, THE panel SHALL show its Certainty_Label and the word "calibrated" or "uncalibrated" from `magnitudeCalibration`.
21. THE panel SHALL show a dark share as a "share of witnesses dark" and SHALL NOT show a count of customers without power.

### Requirement 12: Witness status and disagreement

**User Story:** As a reader, I want every witness of a zone listed in words, so that I know which ones the engine used and which it could not.

#### Acceptance Criteria

1. THE panel SHALL list each Family of the selected Zone with exactly one status word: "used", "stale", "unreachable", "no baseline", "baseline too short" or "no spread", taken from `ZoneResult.witnesses`.
2. WHEN a Family appears in more than one list of `ZoneResult.witnesses`, THE panel SHALL show the first matching word in the order "unreachable", "stale", "no baseline", "baseline too short", "no spread", "used".
3. WHEN a Family is "stale", THE panel SHALL show it with the Hatch and SHALL NOT show it as evidence of an outage.
4. WHEN a Family is "unreachable", THE panel SHALL state that the source could not be reached and SHALL keep this apart from "devices went quiet".
5. THE panel SHALL show the baseline kind (`hour_of_week` or `same_day`) and the number of weeks for each Family that has a baseline.
6. WHILE `ZoneResult.note` is "No witnesses here", THE panel SHALL show that text and no chart.
7. WHEN `ZoneResult.disagreements` is not empty, THE panel SHALL show a notice that names both Families and shows both figures through the Figure_Component, and SHALL NOT show an average of the two.
8. THE panel SHALL show the routes status "intact", "not intact" or "no data" from `witnesses.routesStatus`.
9. THE panel SHALL show the number of supporting blocks and the supporting Families as Figures with Certainty_Label `inferred`.

### Requirement 13: Engine reading and verified account

**User Story:** As a reader, I want what the engine could tell and what the references verified shown apart, so that I never read a reference as an engine result.

#### Acceptance Criteria

1. THE Theatre SHALL show the Engine_Reading and the Verified_Account in two separate sections with separate headings, and SHALL NOT merge them in one sentence, one figure or one label.
2. THE Verified_Account section SHALL show the event onset with its verdict, the `sourceGrade`, the quote in the language of the source, a link to `sourceUrl` and the Certainty_Label `reference`.
3. THE Observatory_App SHALL render every Kind_Label exactly as given in the ZoneResult, on every screen, with the Verbatim_Marker `kind-label`, and SHALL use no second wording for the kind.
4. WHERE the Level of the selected Zone is `watch` or `confirmed`, THE Engine_Reading section SHALL show the attribution: the Kind_Label, the statistic with its lower and upper thresholds, and the Bin at which the kind was decided, with the Certainty_Label `inferred`.
5. WHERE the Level of the selected Zone is `none`, THE Engine_Reading section SHALL show no attribution.
6. WHILE `decidedAt` of the attribution is null, THE Engine_Reading section SHALL show the text "Not decided yet" in place of the Bin of the decision.
7. THE Engine_Reading section SHALL NOT show the text of the Verified_Account as the cause of an event.
8. THE Observatory_App SHALL render every quote of the Verified_Account inside its own element with the Verbatim_Marker `quote` and the credit of its source.
9. THE attribution section SHALL show the two figures that decide the kind: the grid evidence and the routes status.
10. WHEN the `attributionCalibration` is "uncalibrated", THE attribution section SHALL show the word "uncalibrated".

### Requirement 14: Words and states

**User Story:** As a reader, I want plain, exact words, so that I never read more into a figure than it says.

#### Acceptance Criteria

1. THE Observatory_App SHALL show Level_Words and Kind_Labels in sentence case with no exclamation mark.
2. THE Observatory_App SHALL show the word "alert" only for a ZoneResult whose `alert` is true.
3. WHEN a Zone has Level `watch`, THE Observatory_App SHALL describe it as "Watch" and SHALL NOT describe it as an alert.
4. WHERE a Zone has Level `none` and is not a Hatched_Zone, THE Observatory_App SHALL show the Level_Word "Quiet".
5. WHERE a Zone is a Hatched_Zone, THE Observatory_App SHALL NOT show the Level_Word "Quiet" for it.
6. THE Observatory_App SHALL show a probability of an outage alone, in the form "0.93", with no interval.
7. THE Observatory_App SHALL show a dark share with its interval, in the form "0.15 (0.11 to 0.19)".
8. THE Observatory_App SHALL show times in UTC with the local time of the Zone_Time_Zones entry beside it, in the form "10:33 UTC (12:33 Europe/Madrid)".
9. FOR ALL fixed pairs of a UTC instant and an IANA zone in a hand-written table that includes Lisbon, Madrid and an instant on each side of the daylight-saving change, THE time label function SHALL return the string written in the table, and the test SHALL NOT compare the function with the `Intl` formatter.
10. THE Observatory_App SHALL write in its own copy the words "blackout" and "power outage" in no place other than an element with the Verbatim_Marker `kind-label` or `quote`, including event names, the home page, every other page and the Test_Bundle.
11. THE Observatory_App SHALL show sentence case in all copy and no emoji.
12. THE Observatory_App SHALL NOT predict the date of a future outage in any text.

### Requirement 15: Series and gaps

**User Story:** As a reader, I want every line to be drawn only from figures that carry their source, so that no point is invented or filled in.

#### Acceptance Criteria

1. THE Observatory_App SHALL draw a point only from a Fact or from a Series whose source, retrieval time and Certainty_Label the bundle states once for the whole Series.
2. IF a point of a Series is null, THEN THE Observatory_App SHALL draw a gap in the line at that point and SHALL NOT draw it as the lowest value, as zero or as an interpolated value.
3. THE Observatory_App SHALL read no Series from any origin other than its own.
4. IF a Series states no source, no retrieval time or no Certainty_Label, THEN THE Bundle_Validator SHALL reject the Replay_Bundle.

### Requirement 16: Simulation label

**User Story:** As a reader, I want a simulation never to pass as a real event, so that no one takes a test for a real outage.

#### Acceptance Criteria

1. WHILE the loaded Replay_Bundle has `kind` "simulation", THE Observatory_App SHALL show the Simulation_Label, "Simulation. Not a real event.", on every screen of the Theatre.
2. WHILE the loaded Replay_Bundle has `kind` "simulation", THE Observatory_App SHALL show the Simulation_Label also when the Cinema_Class is set.
3. THE Observatory_App SHALL provide no control, query parameter or setting that hides the Simulation_Label.
4. WHILE the Simulation_Label is shown, THE Observatory_App SHALL render it at a size of at least 13 px in a colour pair of at least 4.5:1 contrast.
5. WHEN the Router shows a catalogue row, the home page or any other page for an event whose `kind` is "simulation", THE Observatory_App SHALL show the Simulation_Label beside the event name.
6. IF the `kind` field of a Replay_Bundle is missing or is neither "recorded" nor "simulation", THEN THE Bundle_Validator SHALL reject the bundle.
7. WHILE the replay of a simulation is shown as a page of its own, THE Observatory_App SHALL mark the page as a simulation with a scenario warning and a tag in its header, and SHALL show the Simulation_Label "Simulation. Not a real event." in the shell of the site.

### Requirement 17: Cinema class

**User Story:** As the author of the film, I want a clean view of the map, so that I can record it.

#### Acceptance Criteria

1. WHEN the URL has `?cinema=1`, THE Observatory_App SHALL set the Cinema_Class on the page root.
2. WHILE the Cinema_Class is set, THE Observatory_App SHALL hide the Rail and the right panel by style rules alone.
3. THE Cinema_Class SHALL hold no state of its own and SHALL change no Zone selection, no Bin and no playback.
4. WHILE the Cinema_Class is set, THE Time_Bar keyboard controls SHALL keep working.
5. THE Observatory_App SHALL support no other query parameter that changes the view.
6. THE Observatory_App SHALL show no link to the cinema view on any page.
7. WHEN the user presses Escape while the Cinema_Class is set, THE Observatory_App SHALL remove `?cinema=1` from the URL and SHALL unset the Cinema_Class.

### Requirement 18: The scoreboard page

**User Story:** As a researcher, I want the validation figures with their method, so that I can judge how far to trust the detector.

#### Acceptance Criteria

1. WHEN the path is `/scoreboard`, THE Observatory_App SHALL read `validation/scoreboard.json` and show its top-level `headline` object first.
2. THE Observatory_App SHALL render every number of the `headline` object through the Figure_Component with its unit, source and the Certainty_Label read from that figure in the Scoreboard_File.
3. WHEN a rate figure has `isUpperBound` true, THE Observatory_App SHALL label the figure "95 % upper bound" and SHALL NOT show it as an estimate.
4. WHEN a rate figure has `boundedNotVerified` true, THE Observatory_App SHALL show the words "bounded but not verified" beside it.
5. WHEN a headline field is the string "not run" or "not defined", THE Observatory_App SHALL show that string and SHALL NOT show 0.
6. THE Observatory_App SHALL show the number of control zone-hours next to every false-alarm rate.
7. THE Observatory_App SHALL show the `gateStatus` and the `settingsHash` of the headline.
8. THE Observatory_App SHALL show after the headline the validation table with the detection rows, the ablation rows and the control accounting from the Scoreboard_File.
9. THE Observatory_App SHALL show the method in two paragraphs and a link to `docs/METHOD.md`. WHERE `docs/METHOD.md` is absent at build time, THE build SHALL record the method text as not available, and THE Observatory_App SHALL keep the link and state that the method text is not available yet.
10. THE Observatory_App SHALL show the credit lines of the Scoreboard_File.
11. IF `validation/scoreboard.json` is absent, THEN THE Observatory_App SHALL show "No scoreboard has been built yet", in plain words, in a form that is neither an error nor a figure. IF it is present and fails its type check, THEN THE Observatory_App SHALL show "Scoreboard not built" with the failure reason. In both cases THE Observatory_App SHALL NOT show any figure from another source in its place.
12. THE Observatory_App SHALL take the method paragraphs from the generated build output and SHALL contain no scoreboard figure typed into them.

### Requirement 19: The sources page

**User Story:** As a reader, I want each witness with its credit line, licence and link, so that I know where every figure comes from.

#### Acceptance Criteria

1. WHEN the path is `/sources`, THE Observatory_App SHALL list every witness of the Witness_Registry with its name, its credit line exactly as written in `docs/SOURCES.md`, its licence or terms and a link to its owner.
2. THE Observatory_App SHALL show for each witness whether payloads are recorded in the repository or not stored here.
3. THE Observatory_App SHALL show the "Made with Natural Earth" credit line and the ISC notice of the `world-atlas` package.
4. THE Observatory_App SHALL show no logo of any source.
5. IF a Witness_Registry entry has no credit line or no terms text, THEN THE Observatory_App SHALL show the text "Terms not on record" for that witness and SHALL log the entry id.

### Requirement 20: Layout, accessibility and keyboard

**User Story:** As a person who may open this in an emergency, I want a clear, readable and keyboard-operable interface, so that I can use it on any device.

#### Acceptance Criteria

1. WHILE the viewport is 1440 px wide, THE Observatory_App SHALL show the map across the window, the Rail 320 px wide on the left, the right panel 420 px wide when a Zone is selected and the Time_Bar at the bottom.
2. WHILE the viewport is 390 px wide, THE Observatory_App SHALL show the map on top and a bottom sheet with the Rail and the panel content in the same order as on desktop.
3. THE Observatory_App SHALL produce no horizontal scroll at 390 px and at 1440 px, a check that the Manual_Checklist holds.
4. THE Observatory_App SHALL use the colour tokens of the `design` steering as CSS custom properties and SHALL use no gradient, no glow and no glass effect.
5. THE Observatory_App SHALL use IBM Plex Sans for text and IBM Plex Mono for numbers, times and code, at 13 px for labels, 15 px for body, 20 px for a Zone name and 32 px for the one headline figure of a panel, and no larger size.
6. THE test suite SHALL compute the contrast ratio of every text and background token pair of the stylesheet and SHALL require at least 4.5:1 for each pair.
7. THE Observatory_App SHALL make every control reachable and operable by keyboard, with a visible focus outline.
8. THE Observatory_App SHALL give every interactive element a hit target of at least 44 px on touch screens, a check that the Manual_Checklist holds.
9. THE Observatory_App SHALL give every chart a text summary readable by a screen reader.
10. THE Observatory_App SHALL give the Rail the role and labels of a list whose items hold the same information as the Map.
11. THE Observatory_App SHALL present Level through a word and a pattern as well as a colour.
12. THE Observatory_App SHALL show no emoji, no stock illustration, no mascot, no card inside a card and no centred hero section.
13. THE Manual_Checklist SHALL list the checks of criteria 3 and 8 above, the visible-without-scrolling check of Requirement 3, and a check of the contrast of text as drawn on screen, each with the viewport and the expected result.

### Requirement 21: Motion

**User Story:** As a reader, I want the interface to stay still unless I move it, so that nothing distracts me.

#### Acceptance Criteria

1. THE Observatory_App SHALL run no looping animation, no pulsing and no animated background.
2. WHEN a state changes, THE Observatory_App SHALL transition it once in 200 ms or less.
3. WHERE the user prefers reduced motion, THE Observatory_App SHALL remove every transition.
4. THE Observatory_App SHALL show no spinner that runs for more than 1 second.
5. THE Observatory_App SHALL move the Time_Bar only while Play is on or when the user presses a key or moves the scrubber.
6. THE test suite SHALL scan the source and the stylesheets of `apps/web` and SHALL fail when it finds the word `infinite` or a call to `setInterval`.

### Requirement 22: Network, size and build

**User Story:** As a visitor on a weak connection, I want a small page that talks only to its own server, so that it loads fast and respects my privacy.

#### Acceptance Criteria

1. THE Observatory_App SHALL self-host the IBM Plex fonts through `@fontsource` and SHALL make no request to a font service.
2. THE Observatory_App SHALL make no request to any origin other than its own.
3. THE test suite SHALL scan the source, the stylesheets and the built output of `apps/web` and SHALL fail when it finds a URL to a foreign origin, other than the link targets of the Witness_Registry and the Verified_Account.
4. THE Observatory_App SHALL set no cookie and SHALL load no analytics.
5. THE Production_Build SHALL keep the compressed size of the first load, which is all assets needed before the Map chunk, under 450 KB.
6. THE build SHALL print the first-load size and the total compressed weight of the page with the Map chunk.
7. THE `npm run build` command SHALL copy `catalog/` and `validation/scoreboard.json` into the build output.
8. IF `catalog/` or `validation/scoreboard.json` is absent when `npm run build` runs, THEN THE build SHALL complete and the pages SHALL show the "No replay has been built yet" and "No scoreboard has been built yet" texts of Requirements 4 and 18.
9. THE Production_Build SHALL exclude every Test_Bundle.
10. THE build SHALL start every generated file with a header that names the script and the inputs that produced it.
11. THE build SHALL write the country shapes file, the credit lines and the method text from their inputs, and SHALL NOT take them from hand-edited copies.

### Requirement 23: Test data

**User Story:** As a developer, I want a small test bundle with real Iberian figures, so that component tests do not depend on files that do not exist yet.

#### Acceptance Criteria

1. THE test suite SHALL provide a Test_Bundle built by hand from the Iberian figures in `reference/iberia-witnesses.json` and `reference/events.json`.
2. THE Test_Bundle SHALL carry the marker "test data" in its `name`, SHALL carry `zoneTimeZones` taken from `reference/zone-time-zones.json` (Europe/Madrid for ES, Europe/Lisbon for PT) and SHALL live under a test folder.
3. THE Test_Bundle SHALL contain at least one Zone at each of the Levels `none`, `watch` and `confirmed`, one Hatched_Zone with the note "No witnesses here", one Hatched_Zone with an empty `witnesses.used` and no note, one Zone with a disagreement, one Zone with a provisional Bin, one Zone with no shape in the country file, and one Family with no raw series.
4. THE test suite SHALL provide a variant of the Test_Bundle with `kind` "simulation".
5. THE Production_Build SHALL contain no file from a test folder.
6. WHEN the engine produces a bundle for the Iberian event, THE test suite SHALL replace the hand-written Test_Bundle by that bundle.

### Requirement 24: Tests

**User Story:** As a maintainer, I want component tests and properties for the parts that carry trust, so that a change cannot break them silently.

#### Acceptance Criteria

1. THE test suite SHALL include Vitest and Testing Library component tests for the Rail, the Figure_Component, the Time_Bar, the panel and the Simulation_Label.
2. THE test suite SHALL include a fast-check property that the Rail order is the same for any permutation of its input.
3. THE test suite SHALL include a fast-check property of Requirement 10, criterion 6, on the real position functions of the Time_Bar.
4. THE test suite SHALL include a fast-check property of Requirement 7, criterion 5, on the real fill opacity function.
5. THE test suite SHALL include a fast-check property that the Figure_Component, with the build mode injected as development, throws for any Figure without a source or a Certainty_Label, and, with the build mode injected as production, renders "Figure withheld: source missing" and logs the error.
6. THE test suite SHALL include a fast-check property of the word rule of Requirement 14, criterion 10, over generated Zones, Levels and Kind_Labels, on the rendered pages `/`, `/replay`, `/replay/<event>`, `/scoreboard` and `/sources`, that tells a Kind_Label and a quote from own copy by the Verbatim_Marker.
7. THE test suite SHALL include a fast-check property of the time label function of Requirement 14, criterion 9, that compares the UTC part with hand-written arithmetic and the local part with a hand-written rule of the European summer-time change.
8. THE test suite SHALL include example tests that the Bundle_Validator accepts a valid bundle, rejects each missing or malformed field it reads, and does not throw on a fixed list of JSON values.
9. THE test suite SHALL include an example test that the Map draws exactly the Beacon_Cells that pass the Bundle_Validator.
10. THE test suite SHALL include an example test that Play is a toggle, advances one Bin per Play_Rate step, stops at the last Bin and does not start by itself, using fake timers.
11. THE test suite SHALL include example tests for the states of Requirements 9, 11, 12 and 13: Hatched_Zone, Provisional, Recovering, an open episode, a witness in more than one list, no attribution at Level `none`, "Not decided yet", a missing magnitude, "calibrated" and "uncalibrated", and a Bin with no hindsight result.
12. THE test suite SHALL put each property test in a file named `*.property.test.ts` next to the code it tests.
13. THE test suite SHALL run without a browser download and SHALL include no end-to-end browser test.
