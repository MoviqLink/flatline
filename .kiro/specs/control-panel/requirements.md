# Requirements Document

## Introduction

The web app gets a control panel for blackouts: a new frame, eight pages that read as one line, and the look of the film (Earth at night, amber light, condensed capitals, cool blue labels, a flat amber line). The same answer is shown to internet users as figures and to radio and mesh users as one line of text. The work covers presentation and navigation only, and fixes seven defects seen in a real browser. It derives from `design.md` in this folder.

## Glossary

- **Control_Panel**: the web app in `apps/web` after this work.
- **Live_View**: the pure view of the live reading, derived from the result of `loadApiState` and the current time.
- **Live_State**: one of fresh, stale (older than the reading's own limit) or absent (no file).
- **Top_Bar**: the fixed 64 px bar with menu button, wordmark, status pill and age.
- **Menu**: the panel that lists the eight sections.
- **Section_Page**: one of Overview, Power grid, Connected devices, Blackout history, Accuracy, Radio and mesh, For agents, Method and sources.
- **Figure**: a counter, a chart readout or a labelled number with unit and certainty, marked `data-figure`.
- **Zone_Sheet**: the four-part sheet of a zone: Answer, Evidence, Power or network, Sources.
- **Radio_Desk**: the control on the Radio and mesh page that answers a typed query with the gateway's own parser.
- **Gateway_Parser**: `answerQuery` of `packages/compact`, called through a pure module of `apps/radio`.
- **Replay_Start**: the bin on which a replay opens.

## Requirements

### Requirement 1: Three live states

**User Story:** As a visitor, I want the site to say whether its live reading is fresh, stale or missing, so that I never take an old reading for the present.

#### Acceptance Criteria

1. WHEN the live reading is fresh, THE Live_View SHALL give the counters of the reading, the zones ordered with those above normal first, and the pill "ALL QUIET", "N ON WATCH" or "N CONFIRMED".
2. WHEN the live reading is stale, THE Live_View SHALL say "The live reading is stale" with its time, grey every level, and show the pill "READING STALE".
3. WHEN the live reading is absent, THE Live_View SHALL say "No live reading yet", describe in one line what will appear, link to Blackout history, and show the pill "NOT LIVE" with no counters.
4. THE Live_View SHALL give one hero sentence per state: "No blackout detected.", "Power outage confirmed in Spain.", "Something is wrong in Spain. Not confirmed yet.", "The live reading is stale.", "No live reading yet.".
5. WHEN more than two zones are above normal, THE Live_View SHALL name the first two zones and add "and N more".
6. THE Live_View SHALL use the words "power outage" and "blackout" only when the kind is electrical, and otherwise say disruption with "internet" or "cause undetermined".
7. WHEN a zone has no reading, THE Control_Panel SHALL say "no reading" for it and never "normal" or "quiet".
8. THE Live_View SHALL take the current time as an argument and not read the clock.

### Requirement 2: Frame, menu and navigation

**User Story:** As a visitor, I want one frame with a menu to every section, so that I can move through the site in one logical line.

#### Acceptance Criteria

1. THE Top_Bar SHALL be fixed at 64 px with the menu button labelled "Menu", the wordmark FLATLINE, the status pill and the age.
2. THE Top_Bar SHALL be transparent over the hero, and SHALL turn to the night colour with a 1 px amber line after 40 px of scroll and on every page other than Overview.
3. THE Top_Bar SHALL show the age as "Updated N min ago", recompute it every 30 seconds from the reading time, put the UTC time in its title, and show nothing when the reading is absent.
4. WHEN the menu button is pressed, THE Menu SHALL open from the left over a dimmed page, set `aria-expanded`, and move focus into the panel.
5. WHILE the Menu is open, THE Menu SHALL keep focus inside the panel.
6. WHEN the visitor presses Escape, clicks outside the panel or chooses an entry, THE Menu SHALL close and return focus to the menu button.
7. THE Menu SHALL list the eight sections with a display title and one line each, mark the current page with a left bar and `aria-current`, and end with the link "Text version for a weak signal" to `/lite`.
8. THE Control_Panel SHALL show on every page a footer with three columns (Panel, Proof, Without internet) and the closing line "Open source. Public data only. Every figure carries its source and its certainty."
9. WHEN a visitor opens `/replay` or `/replay/<id>`, THE Control_Panel SHALL lead to `/history` or `/history/<id>`.
10. THE Control_Panel SHALL set its own title and description on each page, and SHALL show a not-found page in the same frame.
11. WHILE the page loads, THE Control_Panel SHALL show hairline skeleton rows and no spinner. WHEN a load is empty or fails, THE Control_Panel SHALL show one bordered sentence in the page's own layout.

### Requirement 3: Look, type and motion

**User Story:** As a visitor, I want the instrument to look like the film and stay readable, so that I can trust it in an emergency.

#### Acceptance Criteria

1. THE Control_Panel SHALL define the tokens night #070A10, panel #0E131C, hairline #1E2633, ink #ECF0F4, ink-soft #8D98A8, light #FFB05C, watch #FFB05C, confirmed #FF5C3C, stale #5B6475 and signal #7EB0C4, in `tokens.css`, `tokens.ts`, `pairs.ts` and `.kiro/steering/design.md`.
2. THE Control_Panel SHALL keep a contrast of at least 4.5:1 for every text pair of ink, ink-soft, light, confirmed, watch and signal on night and on panel.
3. THE Control_Panel SHALL set display text in Barlow Condensed 500 and 600 capitals, body in IBM Plex Sans, and small values, times and codes in IBM Plex Mono with tabular figures, on the scale 12, 16, 20, 32, 56, 72 (40 on phone) and 96 (56 on phone).
4. THE Control_Panel SHALL carry state by an outline style and a word as well as by colour: watch dashed, confirmed solid, stale hatched.
5. THE Control_Panel SHALL draw cards in panel with a 1 px hairline, a radius of at most 2 px and no shadow, and SHALL use inline SVG for every icon and drawing, with no CSS framework, component library or icon font.
6. THE Control_Panel SHALL fade and raise a section 12 px once in 400 ms on first view, settle the hero image from 1.04 to 1 once in 1.2 s, and change a level once in 200 ms.
7. THE Control_Panel SHALL run no looping or automatic motion, and WHERE the visitor prefers reduced motion, THE Control_Panel SHALL remove every transition and animation.
8. THE Control_Panel SHALL keep each CSS file, and each other source file, at or under 150 lines, with CSS split by area.

### Requirement 4: Structure rules of every page

**User Story:** As a visitor, I want every page to open with a plain answer and never show a wall of data, so that I can follow one step at a time.

#### Acceptance Criteria

1. THE Control_Panel SHALL render on each Section_Page exactly one h1 and, before any Figure, one plain sentence that answers the page's question.
2. THE Control_Panel SHALL show at most seven Figures at once outside closed `details` elements.
3. WHEN a list holds more than eight rows, THE Control_Panel SHALL show eight and a control "Show all N".
4. WHERE a table is wide, THE Control_Panel SHALL turn it into stacked rows on a phone.
5. WHEN a method term first appears on a page, THE Control_Panel SHALL explain it in one line taken from a single glossary file, for watch, confirmed, dark share and independent blocks.
6. THE Control_Panel SHALL show credit lines only inside "Sources" blocks and the Method and sources page, and show every rate rounded to at most two decimals with its unit and certainty, with sources on demand.
7. THE Control_Panel SHALL end each page with one button to the next step: Overview to Power grid, Power grid to Connected devices, Connected devices to Blackout history, a replay to Accuracy, Accuracy to Method and sources, Method and sources to Radio and mesh, Radio and mesh to For agents.
8. THE Control_Panel SHALL list a witness that has no live history, such as air sensors and radio receivers, as "Not in the live reading yet", and never as zero or hidden.

### Requirement 5: Overview page

**User Story:** As a visitor, I want a home page with the real state of the grid over the watched zones, so that I see at once whether something is wrong.

#### Acceptance Criteria

1. THE Control_Panel SHALL show a hero of 78% of the window height (88% on phone) with the Earth image, a display label, the hero sentence of Requirement 1, the line "Flatline detects power blackouts from the outside, by listening to the devices that fall silent.", and the buttons "See the zones" and "Replay a real blackout".
2. THE Control_Panel SHALL keep a dark fade from the left over the image so that hero text has a contrast of at least 4.5:1, and SHALL show at bottom right "Image: real positions of public devices on the night Earth. Not a live picture."
3. THE Control_Panel SHALL show four counters: zones watched, confirmed, on watch and no reading.
4. THE Control_Panel SHALL show a flat map at least 480 px high with zones lit by reporting share, and beside it (under it on phone) a zone list with above-normal zones first, each row with name, level chip and dark share as a thin bar and figure.
5. WHEN the visitor chooses a zone, THE Zone_Sheet SHALL open with Answer open, Evidence open on desktop, and Power or network and Sources open on tap.
6. THE Zone_Sheet SHALL load the live bundle only when a zone opens.
7. THE Control_Panel SHALL show "Sources right now" as one chip per source with a word (answered, late, missing) and its age.
8. THE Control_Panel SHALL show "Proven on real blackouts" with three counters from the scoreboard (events replayed, confirmed, missed) and a link to Accuracy.

### Requirement 6: Power grid page

**User Story:** As a visitor, I want to see what grid operators publish against what is normal, so that I can judge the most direct witness.

#### Acceptance Criteria

1. THE Control_Panel SHALL open Power grid with "Where a grid operator publishes its demand, a sudden fall is the most direct witness."
2. THE Control_Panel SHALL show one card per zone with an operator feed, largest shortfall first, with demand now and unit, reference, ratio as a bar, the last eight hours as a line with the reference dashed, the time and the source on demand.
3. THE Control_Panel SHALL show a closed "Zones with no operator feed (N)" that says "Here Flatline relies on devices alone."
4. WHEN the reading is stale or absent, THE Control_Panel SHALL show the card state of Requirement 1 and not a current figure.

### Requirement 7: Connected devices page

**User Story:** As a visitor, I want to see who is reporting and who fell silent, so that I understand the evidence.

#### Acceptance Criteria

1. THE Control_Panel SHALL open Connected devices with "Plugged-in devices report to public networks every few minutes. When the power fails, they stop."
2. THE Control_Panel SHALL show one counter per family of devices, with reporting now of expected.
3. THE Control_Panel SHALL show a map of beacon cells as round dots with a soft halo sized by the square root of the count, and no cell below the minimum device count of the privacy rules.
4. THE Control_Panel SHALL show per zone the reporting share of each family as bars.
5. WHEN the reading is stale or absent, THE Control_Panel SHALL show the state of Requirement 1.

### Requirement 8: Blackout history page

**User Story:** As a researcher, I want to browse past blackouts, so that I can pick one to replay.

#### Acceptance Criteria

1. THE Control_Panel SHALL open Blackout history with "Real blackouts, replayed through the same detector."
2. THE Control_Panel SHALL offer filter chips All, Confirmed, Watch only, Missed and Simulation.
3. THE Control_Panel SHALL show a grid of cards at least 320 px wide, each with the date in mono, the place, the highest level as a chip, the peak dark share as a thin bar, and how far after onset the recording reaches.
4. THE Control_Panel SHALL draw a simulation card with a dashed outline and the text "Simulation. Not a real event."

### Requirement 9: Replay page

**User Story:** As a researcher, I want a replay that opens on evidence and says when it has none, so that I never start on an empty bin.

#### Acceptance Criteria

1. WHEN a replay opens, THE Control_Panel SHALL start at the bin one hour before onset, or at the first bin where a witness is used if that bin is later.
2. WHEN a bin lies before the first bin with a used witness, THE Control_Panel SHALL say "Warming up: not enough history yet" and keep earlier bins reachable.
3. THE Control_Panel SHALL show over the map the place and date, the level word at 96 px (56 on phone) in the level colour, "since HH:MM UTC" with the local time of the zone, the probability, and the dark share with its interval.
4. THE Control_Panel SHALL show a time bar coloured bin by bin by level, the onset marked and labelled, play and pause, speed and the current time in mono.
5. THE Control_Panel SHALL show the Zone_Sheet with a "Missing witnesses" part when any witness is missing.
6. THE Control_Panel SHALL start playback only when the visitor presses play, and SHALL keep cinema mode working.

### Requirement 10: Accuracy page

**User Story:** As a skeptic, I want to see how often Flatline is right and where it failed, so that I can judge the proof.

#### Acceptance Criteria

1. THE Control_Panel SHALL show a verdict sentence in a bordered block, in the confirmed colour when a target is not met.
2. THE Control_Panel SHALL show six counters: events, confirmed, watch only, missed, median delay to confirmed, and alarms called a blackout by mistake.
3. THE Control_Panel SHALL show an events table with level chips, where missed and watch-only rows have the same weight as confirmed rows.
4. THE Control_Panel SHALL show a closed "How this was computed" with the ablation as bars against the full detector, the control accounting, "Computed by npm run validate" and the settings hash.
5. THE Control_Panel SHALL round displayed rates to at most two decimals without changing the scoreboard file.

### Requirement 11: Radio and mesh page

**User Story:** As a citizen or an emergency service, I want to see the one-line answer a radio link carries, so that I can use it without internet.

#### Acceptance Criteria

1. THE Control_Panel SHALL show first, always: "Designed to be asked over radio. Not tested on air."
2. THE Control_Panel SHALL show the sentence "The whole answer for a zone fits in one line of text, short enough for one message on a low-rate radio link. Open to citizens and to emergency services."
3. WHEN the visitor types a query, THE Radio_Desk SHALL answer it in the browser with the Gateway_Parser and packages/compact.
4. THE Radio_Desk SHALL show the reply line in mono exactly as sent, its length in bytes against its limit, and the line decoded field by field in plain words.
5. WHERE the live reading is fresh, THE Radio_Desk SHALL answer from it. Otherwise THE Radio_Desk SHALL let the visitor pick a replay and answer with the line of its bin of highest level, with its `.REC` or `.SIM` mark.
6. WHEN the query is invalid, THE Radio_Desk SHALL show the gateway's own error line.
7. THE Radio_Desk SHALL give for any valid query the same bytes as the gateway.
8. THE Control_Panel SHALL keep the parser in a pure module of `apps/radio` with no Node import, keep the gateway tests passing, and state the change in the final report.
9. THE Control_Panel SHALL show an inline SVG stroke drawing of a handheld radio, a gateway and the line, and two links: the text version and the field node as designed, in three sentences taken from `docs/NODE.md`.

### Requirement 12: For agents page

**User Story:** As a developer, I want to see how software can ask the same questions, so that I can integrate.

#### Acceptance Criteria

1. THE Control_Panel SHALL open For agents with "Software can ask Flatline the same questions. Read only, no key."
2. THE Control_Panel SHALL show three blocks: the JSON file with a "Show one zone" control, the one-line answers with an address pattern and a live example, and the MCP address with a table of tools and a client configuration to copy.
3. WHEN the visitor presses "Show one zone", THE Control_Panel SHALL fetch the file and print at most 30 lines.
4. THE Control_Panel SHALL use only same-origin relative addresses.

### Requirement 13: Method and sources page

**User Story:** As a visitor, I want to know how Flatline knows and whose data it uses, so that I can trust and credit it.

#### Acceptance Criteria

1. THE Control_Panel SHALL show four blocks, each with a small stroke drawing in the signal colour: "Devices that fall silent.", "The grid's own numbers.", "Independent blocks must agree.", "Power or network.", with the sentences of the brief.
2. THE Control_Panel SHALL show one card per source with its name, licence line, link and a chip "Stored here" or "Not stored here".

### Requirement 14: Map defects

**User Story:** As a visitor, I want the map to draw, show land and fit the zones, so that it is useful.

#### Acceptance Criteria

1. THE Control_Panel SHALL load the MapLibre worker URL before the map is created, and the Vite config SHALL set the worker format to "es".
2. THE Control_Panel SHALL add the "stale-hatch" image before any layer uses it and again on `styleimagemissing`.
3. THE Control_Panel SHALL draw every country of `countries.geo.json` as land in #0E141E with hairline borders under the zones, with no name or state for uncovered land and one legend line that says so.
4. WHEN a map opens, THE Control_Panel SHALL fit the view to the zones of the bundle or reading with padding and never closer than the zoom cap.
5. WHEN two zone names collide at a zoom, THE Control_Panel SHALL show the name of the higher level.
6. THE Control_Panel SHALL keep the fake map for tests.
7. THE Control_Panel SHALL lay out the zone list, map and panel at 1440 px wide without overlap, with credit lines out of the top area.

### Requirement 15: Build, budgets and scope

**User Story:** As the owner, I want the build to stay within its rules and the scope to stay small, so that nothing else breaks.

#### Acceptance Criteria

1. THE Control_Panel SHALL add `@fontsource/barlow-condensed` to the dependency allow-list, and the hero images and the worker chunk to the built-site rules and the size budgets, with the worker chunk as a lazy file.
2. THE Control_Panel SHALL set in `index.html` a description, Open Graph tags with the hero image, theme-color #070A10, `lang="en"`, an SVG favicon and a preload of the hero image in use only.
3. THE Control_Panel SHALL show on the hero the image credit text of Requirement 5.
4. THE Control_Panel SHALL request nothing from another origin.
5. THE Control_Panel SHALL change no loader contract, validator, engine, adapter, package, script, catalogue, validation file or Worker, and SHALL write only in `apps/web`, `apps/radio` for the parser module, `.kiro/steering/design.md` and this spec folder.
6. THE Control_Panel SHALL keep existing tests passing and change them only where pinned to the old colour, size, address or navigation.
