# Requirements Document

## Introduction

Today nothing in Flatline is live. This feature adds a live reading: a replay whose window ends now. A snapshot script fetches the last hours from public sources, runs the engine, and writes the reading as plain files. A Worker serves the site and those files and answers software agents. A scheduled workflow refreshes the files. No page is built here. Nothing is deployed, and nothing is fetched from the network in the build session. Files are built from recorded observations, and lite pages are checked by parsing.

Decisions are fixed by the brief and are not reopened: the live reading calls `buildBundle` from the replay-catalog spec over the validation window of 96 bins of 300 s, ending at the last complete bin before `now`. It uses the same engine and the same settings file, with no second runner.

## Glossary

- **Snapshot**: the script run by `npm run live:snapshot` in `scripts/live/`.
- **Reading**: the set of files the Snapshot writes under `live-out/` (git-ignored).
- **Live_Bundle**: a replay bundle of `kind` "live", written to `live/state.json`.
- **State_File**: `api/v1/state.json`, the JSON file a control panel draws from.
- **Line_File**: `api/v1/line/<ZONE>.txt` (long) or `<ZONE>.short.txt` (short), made with `packages/compact`.
- **Lite_Page**: `lite/index.html` or `lite/<ZONE>.html`.
- **Watch_List**: `scripts/live/zones.json`, the zones the Snapshot reads.
- **Worker**: `apps/worker`, deployed as `flatline-observatory`.
- **Origin**: the host named by the Worker variable `LIVE_ORIGIN`.
- **MCP_Endpoint**: the `/mcp` route of the Worker.
- **Workflow**: `.github/workflows/live-reading.yml`.
- **Now**: the instant passed to the Snapshot as an argument. Pure code never reads the wall clock.
- **Last_Bin**: the last complete 300 s bin before Now.
- **Restricted_Value**: a raw value of a witness whose terms do not allow storing or re-serving it (see `docs/SOURCES.md` and `data-truth.md`).
- **Missing_Witness**: a source that did not answer within its timeout in this Snapshot.
- **Stale_Age**: 45 minutes between Now (of the reader) and `generatedAt`.
- **No_Reading**: the state of a zone for which no usable witness exists in the window. It is never "normal".

## Requirements

### Requirement 1: Live reading as a replay ending now

**User Story:** As a maintainer, I want the live reading to use the replay machinery, so that live and replayed results come from one engine.

#### Acceptance Criteria

1. WHEN the Snapshot receives observations and Now, THE Snapshot SHALL call `buildBundle` over 96 bins of 300 s ending at the Last_Bin, with the engine and settings file used by the catalogue.
2. THE Snapshot SHALL receive Now as an argument and SHALL NOT read the wall clock in pure code.
3. FOR ALL equal observations and equal Now, THE Snapshot SHALL write byte-identical content in every file of the Reading.
4. THE Snapshot SHALL read zones from the Watch_List, which holds the countries of the catalogue and the simulation scenario, at most 30 zones.
5. IF the Watch_List holds more than 30 zones, THEN THE Snapshot SHALL stop with an error that names the limit.

### Requirement 2: Live bundle kind

**User Story:** As a developer, I want a bundle kind "live", so that a live reading can never pass as a recorded event.

#### Acceptance Criteria

1. THE catalog-types package SHALL accept `kind` "live" with no verified account, no assumed onset, the name "Live reading" followed by the time of the Last_Bin, and `generatedAt` equal to Now.
2. IF a bundle of kind "recorded" or "simulated" carries a live mark, THEN THE validator SHALL reject it.
3. IF a bundle of kind "live" lacks a live mark or carries a verified account or an assumed onset, THEN THE validator SHALL reject it.
4. FOR ALL Live_Bundles, THE validator SHALL accept the bundle, and for each live mark removed or added wrongly, THE validator SHALL reject it (property).

### Requirement 3: Fetching and failing alone

**User Story:** As an operator, I want each source to fail alone, so that one outage of a source does not hide the rest.

#### Acceptance Criteria

1. THE Snapshot SHALL fetch with the fetchers of `scripts/fixtures-fetch`, with the window ending at Now, and SHALL add no endpoint not listed in `docs/SOURCES.md`.
2. WHEN a source does not answer within its timeout, THE Snapshot SHALL still write the Reading, name the Missing_Witness, and keep the last time that witness was seen.
3. THE Snapshot SHALL NOT carry a value forward from an earlier Snapshot.
4. WHILE a zone depends only on Missing_Witnesses, THE Snapshot SHALL report that zone as No_Reading and not as normal.
5. FOR ALL readings with one source failing, THE Snapshot SHALL write the Reading, name the missing witness, and report no zone that depends only on that source as normal (property).

### Requirement 4: Files of the Reading

**User Story:** As a consumer, I want fixed file paths, so that the site, the Worker and agents read the same files.

#### Acceptance Criteria

1. THE Snapshot SHALL write `live/state.json`, `api/v1/state.json`, `api/v1/line/<ZONE>.txt`, `api/v1/line/<ZONE>.short.txt`, `lite/index.html` and `lite/<ZONE>.html` under `live-out/`.
2. THE repository `.gitignore` SHALL list `live-out/`.
3. THE root `package.json` SHALL define `live:snapshot`.
4. FOR ALL zones in a Reading, THE Line_File SHALL decode with `packages/compact` to the level, kind and figures of that zone in the State_File (property).
5. WHEN the Snapshot has built the files of the Reading and the Watch_List is valid, THE Snapshot SHALL ask NASA GIBS for the night picture of its zones, at most six requests per run with the fallback requests included, and SHALL write one PNG per zone as `live/satellite/<ZONE>-<date>.png` and the index `live/satellite/index.json`.
6. THE index SHALL hold the layer, the source name "NASA GIBS", a `retryAfter` time, the last attempt per zone, and per zone the product `date`, `acquiredAt` null, the `retrievedAt` time, the width, the height and the SHA-256 digest of the picture.
7. WHEN a request returns no valid picture, THE Snapshot SHALL keep the picture of the previous Reading for that zone with its original date and retrieval time, only while its file is present, within the size limits, and its digest equals the one in the previous index.
8. WHEN the source is unavailable, THE Snapshot SHALL stop the picture requests of that run and set `retryAfter` one hour ahead, and WHEN a zone was tried for a day THE Snapshot SHALL NOT try it again for that day within one hour.
9. THE Snapshot SHALL NOT fail the Reading when the pictures cannot be collected.

### Requirement 5: State file content

**User Story:** As a control-panel author, I want one JSON file with the whole reading, so that I can draw it without other calls.

#### Acceptance Criteria

1. THE State_File SHALL hold a `reading` part with `generatedAt`, the window, the Stale_Age of 45 minutes, and counts of zones watched, zones per level and zones with No_Reading.
2. THE State_File SHALL hold a `zones` part with, per zone, the name, level, probability, kind (power or network) with the two figures behind it, dark share with interval, since when (the first bin of the current level), supporting witness blocks, missing witnesses, and the long line.
3. THE State_File SHALL hold a `grid` part with, per zone where an operator publishes demand through an existing adapter, the latest demand with unit and time, the reference the engine compares with, their ratio, and a series of the last eight hours, and SHALL list each zone with no operator feed as such in words.
4. THE State_File SHALL hold a `devices` part with, per family, the devices reported in the Last_Bin against expected, worldwide over the Watch_List and per zone, and the reporting share per zone for the last eight hours.
5. THE State_File SHALL hold a `sources` part with, per source, the last observation time, whether it answered in this Snapshot, and its credit line exactly as in `docs/SOURCES.md`.
6. THE State_File SHALL give every figure its source, observation time and certainty.
7. THE Reading SHALL NOT contain a Restricted_Value in any file; derived figures MAY appear.
8. FOR ALL readings, THE files SHALL contain no Restricted_Value (property).
9. THE State_File SHALL NOT state when power returns.
10. THE docs/API.md file SHALL document the State_File with one example.
11. WHERE a zone has a notice of its distributor, THE State_File SHALL hold a `distributorOutages` part with, per such zone, `status` ("published", "stale" or "unavailable"), the `updatedAt` time of the dataset, `openUnplanned` as a Fact or null, and the `datasetUrl`, and SHALL leave the part out when no zone has one.
12. THE `distributorOutages` part SHALL be separate from the level, probability and dark share of the detector, and the validator of the State_File SHALL check it.

### Requirement 6: Lite pages

**User Story:** As a person on a weak signal, I want a small text page, so that I can read the state of a zone during an outage.

#### Acceptance Criteria

1. THE `lite/index.html` page SHALL list zones above normal first, then the other zones as a compact list, each linking to its page.
2. THE `lite/<ZONE>.html` page SHALL show the level in words, probability, dark share, since when, witnesses, the reading time and the zone's long line.
3. THE Lite_Page SHALL be plain HTML with no script, no external resource, no image, system fonts, and inline colours #070A10 (background), #ECF0F4 (text), #FFB05C and #FF5C3C (levels), always with the level word.
4. THE Lite_Page SHALL be readable at 320 px width and SHALL be smaller than 15,000 bytes.
5. THE Lite_Page SHALL print the reading time in UTC and the sentence "If this time is more than 45 minutes old, the reading is stale."
6. WHERE a refresh is used, THE Lite_Page SHALL use a meta refresh of 5 minutes.
7. THE Lite_Page SHALL name a zone with No_Reading as "no reading".
8. FOR ALL readings with up to 30 zones, every Lite_Page SHALL be smaller than 15,000 bytes, contain no `<script` and no `http://` or `https://` resource, and `lite/index.html` SHALL name every zone (property).
9. THE Snapshot SHALL write `lite/es/index.html` and `lite/es/<ZONE>.html`, the Lite_Pages in Spanish, from the same State_File, with the machine line of a zone kept in English, and THE Worker SHALL serve `/lite/es` and `/lite/es/` as `/lite/es/index.html`.

### Requirement 7: Worker

**User Story:** As an operator, I want one Worker for site and files, so that deployment is one unit within the free plan.

#### Acceptance Criteria

1. THE Worker SHALL replace the stub in `apps/worker`, with `wrangler.toml` name `flatline-observatory`.
2. THE Worker SHALL serve the built site as static assets with a fallback to the single-page entry.
3. WHEN a request path starts with `/live/`, `/api/` or `/lite`, THE Worker SHALL fetch the same path from the Origin, cache the answer for 60 s, and set the content type and `access-control-allow-origin: *`.
4. IF the Origin fails or `LIVE_ORIGIN` is empty, THEN THE Worker SHALL answer 503 with one plain sentence.
5. THE Worker SHALL use no storage, no cron trigger and no key, and SHALL stay within the free-plan budget of `tech.md`.
6. THE Worker tests SHALL call its fetch handler with a fake Origin, and wrangler SHALL NOT be run.

### Requirement 8: MCP endpoint

**User Story:** As the author of a software agent, I want read-only tools over the Reading, so that an agent can ask about zones.

#### Acceptance Criteria

1. THE MCP_Endpoint SHALL answer POST with plain JSON, keep no session, and answer 405 to any other method.
2. THE MCP_Endpoint SHALL implement `initialize`, `tools/list` and `tools/call` for the protocol version declared by `@modelcontextprotocol/sdk` installed for `mcp/` (1.32.2, `2025-11-25`), by hand when the library does not run in a Worker, and SHALL state which was done in `docs/API.md`.
3. THE MCP_Endpoint SHALL offer the tools `list_zones`, `get_zone`, `get_line` (zone, long or short), `list_blackouts` (catalogue index) and `get_scoreboard` (headline figures).
4. THE MCP_Endpoint SHALL put the reading time in every result and SHALL say when the reading is older than the Stale_Age.
5. THE MCP_Endpoint SHALL call no model and store nothing.
6. FOR ALL zones and readings, `get_zone` and `get_line` through the MCP_Endpoint SHALL return exactly what the files hold (property).
7. THE docs/API.md file SHALL give the MCP_Endpoint address and a client configuration to copy.

### Requirement 9: Scheduled workflow

**User Story:** As a maintainer, I want the files refreshed on a schedule, so that the Worker has a current reading.

#### Acceptance Criteria

1. THE Workflow SHALL run every 15 minutes and on demand.
2. WHEN the Workflow runs, THE Workflow SHALL install, run `npm run live:snapshot`, and publish `live-out/` as the only commit of branch `live`.
3. THE Workflow SHALL NOT write to the default branch.

### Requirement 10: Types and loaders for the next spec

**User Story:** As the author of the next spec, I want typed loaders, so that pages can read the files safely.

#### Acceptance Criteria

1. THE catalog-types package SHALL export the type and the validator of the State_File.
2. THE `apps/web/src/data/loaders.ts` file SHALL hold two loaders, for `/live/state.json` and `/api/v1/state.json`, from the same origin and validated, each returning "absent" or "stale" as an explicit result.
3. THE change SHALL leave every page and component of `apps/web` unchanged.

### Requirement 11: Steering and limits

**User Story:** As a maintainer, I want steering and scope to match the design, so that later work follows it.

#### Acceptance Criteria

1. THE `.kiro/steering/tech.md` paragraph on `apps/worker` and storage SHALL describe the scheduled snapshot, the files, the Worker serving them and answering agents, with no cron in the Worker and no database, and SHALL keep the free-plan budget section.
2. THE change SHALL leave `packages/engine`, `packages/adapters`, `packages/compact`, `reference/`, `validation/`, `catalog/` and the settings file unchanged.
3. THE source files SHALL hold at most 150 lines each.
4. THE pages and files SHALL name no other company's product.
5. THE Snapshot SHALL NOT mark a zone "confirmed" on one block alone.
