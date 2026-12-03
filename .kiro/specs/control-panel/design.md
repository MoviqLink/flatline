# Design Document: Control panel

## Overview

The web app gets a new frame and eight pages that read as one line: Overview, Power grid, Connected devices, Blackout history, Accuracy, Radio and mesh, For agents, Method and sources. The look is the film's: Earth at night, amber light, condensed capitals, cool blue labels, a flat amber line. The change is presentation and navigation only. No loader contract, validator, engine, adapter, package, script, catalogue, validation file or Worker changes.

The same answer reaches two kinds of reader. The site shows it as figures and charts, and the Radio and mesh page shows it as one line of text that a radio or mesh link carries. The page runs the gateway's own parser in the browser, so the line shown is the line a radio user would receive.

Seven defects seen in a real browser are fixed in the same work (map worker, hatch image, land, view fit and label collision, replay start bin, 1440 layout, scoreboard wall). Language is TypeScript (strict, ES modules), React, Vite, MapLibre GL JS, as in the repository rules.

Scope of writes: `apps/web`, `apps/radio` (one pure module and one export, so the parser can be imported by the browser), `.kiro/steering/design.md`, this spec folder.

## Architecture

```mermaid
graph TD
  Loaders["data/loaders.ts (unchanged)"] --> Live["LiveContext: loadApiState, every 60 s"]
  Loaders --> Cat["CatalogContext, ScoreboardContext (existing)"]
  Live --> Status["live/live-state.ts: pure LiveView"]
  Status --> Bar["shell/TopBar: pill + age"]
  Status --> Hero["pages/home: hero, counters"]
  Live --> Pages["pages: grid, devices, radio, agents"]
  Cat --> Hist["pages: history, replay"]
  Router["router (adds new paths, redirects)"] --> Frame["shell/Frame: TopBar, Menu, main, Footer"]
  Frame --> Pages
  Pages --> Sheet["zone sheet: Answer, Evidence, Power or network, Sources"]
  Sheet -->|"on open only"| LiveBundle["loadLiveBundle (large)"]
  Pages --> Map["map/Map (lazy chunk + worker chunk)"]
  Radio["apps/radio/src/query-reply.ts (pure)"] --> Desk["pages/radio: radio desk"]
  Compact["packages/compact"] --> Radio
  Compact --> Desk
```

Layers follow the repository rules: the web app imports the engine, compact and catalog-types only through their public exports. `apps/radio` gains a module with no Node import.

### Folder layout (every source file and every CSS file at most 150 lines)

```
apps/web/src/
  styles/      tokens.css  type.css  frame.css  hero.css  card.css  chip.css  button.css  motion.css  (plus existing base.css)
  shell/       Frame.tsx TopBar.tsx Menu.tsx Footer.tsx NextStep.tsx  + shell.css, menu.css, footer.css
  live/        LiveContext.tsx live-state.ts live-words.ts  (pure view of the three live states)
  copy/        glossary.ts Glossary.tsx pages.ts (titles, opening sentences, descriptions, next steps)
  ui/          Section.tsx Counter.tsx Chip.tsx Card.tsx ShowAll.tsx Skeleton.tsx Notice.tsx Sparkline.tsx
  sheet/       ZoneSheet.tsx AnswerBlock.tsx EvidenceBlock.tsx CauseBlock.tsx SourcesBlock.tsx
  pages/       one folder per page: overview/ grid/ devices/ history/ replay/ accuracy/ radio/ agents/ method/ plus NotFoundPage
  map/         existing, plus land.ts labels.ts view.ts
  drawings/    inline SVG strokes: RadioDrawing, SilentDevices, GridNumbers, Blocks, PowerOrNetwork, Logo, Favicon
```

CSS is plain files by area, imported from the component that owns the area. No CSS framework, component library or icon font. Icons and drawings are inline SVG.

## Components and Interfaces

### Live view (pure)

```ts
type LiveFreshness = "fresh" | "stale" | "absent";
type PillKind = "quiet" | "watch" | "confirmed" | "stale" | "not_live";

interface LiveView {
  freshness: LiveFreshness;
  generatedAt: number | null;            // UTC epoch seconds
  ageSeconds: number | null;
  pill: { kind: PillKind; text: string };   // "ALL QUIET", "2 ON WATCH", "1 CONFIRMED", "READING STALE", "NOT LIVE"
  heroLabel: string;                     // "LIVE READING · UPDATED 4 MIN AGO", "READING STALE", "NOT LIVE"
  heroSentence: string;
  counters: { watched: number; confirmed: number; onWatch: number; noReading: number } | null;
  zones: ZoneRow[];                      // above normal first; levels forced to "grey" when stale
}

function liveView(result: LoadLiveResult<StateFile>, now: number): LiveView;
function sentenceFor(above: ZoneRef[], confirmed: boolean): string;
function ageText(seconds: number): string;   // "just now", "4 min ago", "2 h ago", "3 days ago"
```

`sentenceFor` rules: none above normal gives "No blackout detected." One or two zones list the names ("Power outage confirmed in Spain.", "Something is wrong in Spain and Portugal. Not confirmed yet."). More than two lists the first two names then "and N more". Confirmed wins over watch. "Power outage" is used only when the kind is electrical, otherwise "Disruption confirmed in X, cause undetermined" or "internet" (word rule of the design steering file). Stale: "The live reading is stale." Absent: "No live reading yet."

### Frame

| Component | Contract |
| --- | --- |
| `TopBar` | 64 px, fixed. Menu button (44 px, label "Menu", `aria-expanded`, `aria-controls`), wordmark, status pill, age. Transparent over the hero, solid after 40 px of scroll or on any other page. Age recomputed every 30 s from `generatedAt`, UTC time in `title`; absent shows nothing. |
| `Menu` | Panel 360 px from the left (full width on phone), dimmed backdrop. Eight entries from one list `NAV` (path, title, line), `aria-current="page"` on the current one, a text-version link at the bottom. Closes on Escape, backdrop click or choice. Traps focus, returns focus to the button. |
| `Footer` | Three columns and the closing line. Built from the same `NAV` list. |
| `NextStep` | One button to the next page: Overview to Power grid to Connected devices to Blackout history; a replay to Accuracy; Accuracy to Method and sources; Method and sources to Radio and mesh; Radio and mesh to For agents. Power grid, Connected devices and For agents end the chain as set by the brief (history and agents have no further step except where listed). |
| `usePageMeta(page)` | Sets `document.title` ("Power grid · Flatline") and the description meta from `copy/pages.ts`. |

Router: adds `/grid`, `/devices`, `/history`, `/history/<id>`, `/radio`, `/agents`. `/replay` and `/replay/<id>` resolve to a redirect (history replace) to the new path. `apps/web/build/spa-fallback.ts` lists the new paths. The theatre keeps `?cinema`.

### UI primitives

`Section` (display title in `--light`, one line `--ink-soft`, hairline), `Counter` (2 px amber bar, label, figure, unit, certainty), `Chip` (outlined, 24 px), `Card`, `ShowAll` (shows eight rows and "Show all N"), `Skeleton` (hairline rows), `Notice` (one bordered sentence), `Glossary` (one line per term, first appearance on a page). Glossary text lives only in `copy/glossary.ts`.

### Figure budget

A figure is a `Counter`, a chart readout, or a labelled number with unit and certainty. Every figure element carries `data-figure`. A list of rows counts as one block, and a table row is not a figure. The test counts `[data-figure]` not inside a closed `details`.

Decision: Overview has four counters plus three proven counters, which is exactly seven. The zone sheet figures are inside the opened sheet, which replaces the proven block on screen only when closed details hide the rest (see Pages).

### Map

```ts
interface MapSetup {
  loadLibrary(): Promise<{ maplibre: MapLibreModule }>;   // sets worker URL first
  addHatch(map): void;                                    // before layers, and on "styleimagemissing"
  addLand(map, countries): void;                          // all countries, #0E141E, borders --hairline
  fit(map, zones, padding, maxZoom): void;
  visibleLabels(candidates: LabelBox[], rank: (l) => number): LabelBox[];
}
```

The fake map for tests stays and gets the same new calls as no-ops. Land sits under zones. Land with no zone has no name and no state. One legend line says so.

## Data Models

No new data contract. The views derive from `StateFile` (reading, zones, grid, devices, sources), `ReplayBundle`, `CatalogIndex` and `ScoreboardFile`. Derived types:

```ts
type Level = "none" | "watch" | "confirmed" | "no_reading";
interface ZoneRow { code: string; name: string; level: Level; darkShare: number | null; probability: number | null; greyed: boolean }
interface ReplayStart { bin: number; warmingUp: boolean }      // see algorithm 3
interface RadioReply { lines: readonly string[]; bytes: number[]; limit: number; mark: "LIVE" | "REC" | "SIM"; decoded: DecodedField[] | null; error: string | null }
interface DecodedField { token: string; words: string }        // "D0.15" -> "15 % of devices silent"
```

Rounding: rates and shares are shown with at most two decimals (`formatRate`). The raw value is never printed. Sources open on demand through a closed `details` next to the figure, never after each figure.

Colour tokens (`styles/tokens.css`, `tokens.ts`, `pairs.ts`, steering file): `--night #070A10`, `--panel #0E131C`, `--hairline #1E2633`, `--ink #ECF0F4`, `--ink-soft #8D98A8`, `--light #FFB05C`, `--watch #FFB05C`, `--confirmed #FF5C3C`, `--stale #5B6475`, `--signal #7EB0C4`. Text pairs to test: ink, ink-soft, light, confirmed, watch, signal each on night and on panel (stale never text). Level is never carried by colour alone: watch is dashed plus the word, confirmed is solid plus the word, stale is hatched plus the word.

Type: Barlow Condensed 500 and 600 (display, capitals), IBM Plex Sans (text), IBM Plex Mono tabular (values, times, codes). Scale 12, 16, 20, 32, 56, 72 (40 phone), 96 (56 phone). Fonts come from `@fontsource`, subset latin, imported in `styles/fonts.ts`.

Build and checks: `@fontsource/barlow-condensed` goes into the dependency allow-list. The hero images (`public/hero/earth-1920.webp`, `earth-808.webp`) go into the built-site rules and size budgets. `maplibre-gl-worker-*.js` (about 560 KB) is a lazy file in `sizes.ts` (new prefix). `vite.config.ts` gets `worker: { format: "es" }`. `index.html` gets description, Open Graph tags with the hero image, `theme-color #070A10`, `lang="en"`, an SVG favicon (flat amber line on night) and two preload links with `media` queries (`imagesrcset`) so only the image in use loads.

## Algorithmic Pseudocode

### 1. Live view

```pascal
ALGORITHM liveView(result, now)
INPUT: result of type LoadLiveResult<StateFile>, now in UTC seconds
OUTPUT: view of type LiveView

BEGIN
  IF result IS absent THEN RETURN absentView()
  state ← result.value
  age ← now - state.reading.generatedAt
  stale ← (result IS stale)
  zones ← orderAboveNormalFirst(state.zones)
  IF stale THEN zones ← FOR each z: z.greyed ← true
  counters ← countsOf(state)            // from reading counts, not recomputed from rows
  RETURN view with pill, label, sentence by freshness and level
END
```

**Preconditions:** `now` is passed in, never read from the clock.
**Postconditions:** a stale view never has `pill.kind` of `quiet`, `watch` or `confirmed`, and no zone with `greyed = false`. A zone with level `no_reading` is counted under "no reading" and never under "quiet". Absent gives `counters = null`.

### 2. Label collision

```pascal
ALGORITHM visibleLabels(candidates, rank)
BEGIN
  sorted ← sort candidates by rank descending (confirmed, watch, none), then by code
  kept ← empty list
  FOR each c IN sorted DO
    ASSERT every k IN kept does not overlap another k
    IF NOT overlapsAny(c.box, kept) THEN append c to kept
  END FOR
  RETURN kept
END
```

**Loop invariant:** `kept` holds pairwise non-overlapping boxes. **Postcondition:** if two boxes collide, the one of the higher level is in the result. Run on every `moveend`.

### 3. Replay start bin

```pascal
ALGORITHM replayStart(bundle)
BEGIN
  target ← binAtOrBefore(bundle, bundle.onset - 3600)
  IF bundle.bins[target].witnesses.used > 0 THEN RETURN (target, false)
  first ← first bin i >= target with witnesses.used > 0
  IF first EXISTS THEN RETURN (first, true) ELSE RETURN (target, true)
END
```

**Postcondition:** all earlier bins stay reachable on the time bar. A bin with `used = 0` shows "Warming up: not enough history yet" and never "No witnesses here" when it lies before the first used bin. When `warmingUp` is false no bin before the target is changed.

### 4. Land and view

`addLand` adds one source from `countries.geo.json`, a fill layer `#0E141E`, a line layer in `--hairline`, below zone layers. `fit` computes the bounds of the zones of the bundle or reading, pads them, and caps zoom by `maxZoom` (a setting in `settings.ts`). With no zones the view is the world.

### 5. Radio desk

```pascal
ALGORITHM deskReply(query, lookup, limit)
BEGIN
  IF utf8Length(query) > maxInputBytes THEN RETURN gatewayNotUnderstood()
  lines ← answerQuery(query, lookup)          // the gateway's parser (packages/compact)
  RETURN (lines, byteLength(each line), limit, mark, decode(first line))
END
```

`apps/radio/src/query-reply.ts` holds the pure part now inside `gateway.ts` (input size check, call of `answerQuery`) using `TextEncoder` and no `node:` import. `gateway.ts` calls it, so its behaviour and tests stay. The package exports `./desk`. If the existing tests need the old internal name, it is kept as a re-export. `decode` reads the line fields of `docs/RADIO.md` (format tag, zone, time, level, kind, P, D, I, B, SINCE, EASING) and turns each into words. The lookup is built from the live reading when fresh, otherwise from the replay bundle chosen by the visitor, in the bin of highest level, and the line carries its `.REC` or `.SIM` mark.

## Pages

| Page | Opening sentence (one `h1` per page) | Fresh | Stale | Absent |
| --- | --- | --- | --- | --- |
| Overview `/` | "Flatline detects power blackouts from the outside, by listening to the devices that fall silent." | Hero, four counters, map and zone list, sheet, sources right now, proven counters | "The live reading is stale", its time, levels greyed | "No live reading yet", what will appear, link to Blackout history |
| Power grid `/grid` | "Where a grid operator publishes its demand, a sudden fall is the most direct witness." | One card per zone with feed, largest shortfall first; closed "Zones with no operator feed (N)" | Same cards, greyed, with the time | Notice and link |
| Connected devices `/devices` | "Plugged-in devices report to public networks every few minutes. When the power fails, they stop." | One counter per family, beacon map, per-zone bars | Greyed with time | Notice and link |
| Blackout history `/history` | "Real blackouts, replayed through the same detector." | Independent of live state | Same | Same |
| Replay `/history/<id>` | Place and date, level word | Independent of live state | Same | Same |
| Accuracy `/scoreboard` | Verdict sentence | Independent of live state | Same | Same |
| Radio and mesh `/radio` | "Designed to be asked over radio. Not tested on air." first, then the one-line sentence | Desk answers from the live reading | Desk uses a replay, says why | Desk uses a replay |
| For agents `/agents` | "Software can ask Flatline the same questions. Read only, no key." | Live example line shown | Example marked stale | Example absent, address kept |
| Method and sources `/sources` | "How it knows" | Independent of live state | Same | Same |

Rules for every page: display title and one plain sentence before any figure; at most seven figures outside closed details; lists longer than eight rows show eight and "Show all N"; a wide table becomes stacked rows on phone; method terms explained once per page through `Glossary`; loading is skeleton rows; an empty or failed load is one bordered sentence in the page's own layout; credit lines appear only inside "Sources" and on the sources page, never as a top line.

Sheet (Overview and Replay): "Answer" open, "Evidence" open on desktop, "Power or network" and "Sources" closed. Evidence loads `loadLiveBundle` only when a zone opens. Witnesses with no live history (air sensors, radio receivers) read "Not in the live reading yet", never zero, never hidden. A zone with no reading says "no reading", never "normal".

Replay: level word 96 px (56 phone) in the level colour, "since HH:MM UTC" with the zone's local time, probability, dark share with interval. Time bar coloured bin by bin by level, onset marked and labelled, play and pause, speed, current time. "Missing witnesses" lists the absent ones. Cinema mode keeps working. Playback never starts by itself.

Accuracy: verdict block takes `--confirmed` when a target is not met. Six counters (events, confirmed, watch only, missed, median delay to confirmed, false blackout alarms), table with level chips and equal weight for missed and watch-only rows, closed "How this was computed" (ablation bars against the full detector, control accounting, "Computed by npm run validate", settings hash). Figures are rounded for display only.

For agents: three blocks. The "Show one zone" control fetches `/api/v1/state.json`, prints at most 30 lines of one zone, and never requests another origin. Addresses are same-origin and relative. MCP tools come from `docs/API.md` (`list_zones`, `get_zone`, `get_line`, `list_blackouts`, `get_scoreboard`) as a table, with the client configuration to copy.

Motion: sections fade and rise 12 px once in 400 ms on first view; the hero image settles from 1.04 to 1 once in 1.2 s; a level change transitions once in 200 ms; nothing loops; `prefers-reduced-motion` removes all of it. The existing static check that bans `infinite` and `setInterval` stays; the 30 s age refresh uses a chained `setTimeout`.

## Correctness Properties

### Property 1: Stale view

For any `StateFile`, `now` and freshness, a stale view has no zone with `greyed = false` and a pill of kind `stale`.

**Validates: Requirements 1.2**

### Property 2: Sentence length

For any list of zones above normal, `sentenceFor` names at most two zones and adds "and N more" exactly when more than two exist.

**Validates: Requirements 1.5**

### Property 3: Absent reading

`liveView` of an absent reading gives `counters = null` and the sentence "No live reading yet."

**Validates: Requirements 1.3**

### Property 4: No reading is not normal

A zone whose level is `no_reading` never renders the word "normal" or "quiet".

**Validates: Requirements 1.7**

### Property 5: Replay start

For any bundle, `replayStart(bundle).bin` is at or before the first bin with witnesses used, or equals it. `warmingUp` is true exactly when the bin differs from onset minus one hour or has none used.

**Validates: Requirements 9.1, 9.2**

### Property 6: Label collision

For any set of label boxes, `visibleLabels` returns non-overlapping boxes and drops a box only for one of equal or higher rank.

**Validates: Requirements 14.5**

### Property 7: Radio desk bytes

For any valid query and lookup, the radio desk's lines equal the lines `answerQuery` returns inside the gateway, byte for byte (fast-check).

**Validates: Requirements 11.7**

### Property 8: Radio desk error

For any invalid query, the desk shows the gateway's own error line.

**Validates: Requirements 11.6**

### Property 9: Rate rounding

`formatRate(x)` has at most two decimals for any finite `x`.

**Validates: Requirements 4.6, 10.5**

### Property 10: Show all

For any list of N rows, `ShowAll` renders `min(N, 8)` rows and a control only when N is above 8.

**Validates: Requirements 4.3**

### Property 11: Contrast

Every text token pair in `TEXT_PAIRS` has contrast of at least 4.5:1.

**Validates: Requirements 3.2**

### Property 12: Page structure

Every page renders exactly one `h1`, its opening sentence and its closing button. No view has more than seven `[data-figure]` outside a closed `details`.

**Validates: Requirements 4.1, 4.2, 4.7**

### Property 13: Old addresses

`/replay` and `/replay/<id>` lead to `/history` and `/history/<id>`.

**Validates: Requirements 2.9**

### Property 14: Same origin

No page requests another origin (existing static check on source and built files).

**Validates: Requirements 15.4**

## Error Handling

| Condition | Response | Recovery |
| --- | --- | --- |
| Live file missing | Absent state, "No live reading yet" | Link to Blackout history; the next load tries again |
| Live reading older than its own limit | Stale state, levels greyed with the reading time | A later fresh file replaces it |
| Live file invalid or unreachable | Notice "The live reading could not be read." Not shown as quiet | Next refresh |
| Bundle of one zone fails to load | Notice inside the Evidence block, Answer stays | Reopen the zone |
| Map library or worker fails | The map area shows one bordered sentence; the zone list still works as the accessible equivalent | Reload |
| Hatch image missing during a style change | Added again on `styleimagemissing` | None needed |
| Unknown replay id | Existing "no such replay" page in the new frame | Link to Blackout history |
| Radio query invalid or too long | The gateway's own error line, shown in the desk | Edit the query |
| MCP or JSON fetch fails in "Show one zone" | One-line notice, nothing printed | Retry |

## Testing Strategy

Only web tests run during tasks (`npm test -w @flatline/web`, Vitest with jsdom). The full check and the web build run once at the end.

- Unit and component: `liveView` for each state including two and four zones above normal; top bar pill and age; hero sentence; menu opens, closes with Escape, traps focus, sets `aria-expanded`, marks the current page; router redirects; each page renders one `h1`, its opening sentence and closing button; figure budget per page; `ShowAll` with twenty rows; stale reading never shows a level as current; replay start bin; label collision; fake map receives hatch, land and fit calls; scoreboard rounding.
- Property (fast-check, `*.property.test.ts`): properties 2, 5, 6, 7, 9, 10.
- Existing tests stay green. They change only where pinned to the old colour, size, address or navigation.
- Static checks: dependency allow-list holds Barlow Condensed; built-site rules cover hero images, the worker chunk and no foreign URL; size budgets list the worker chunk as lazy.
- Tests in `apps/radio` are not run during tasks. The final check runs them once, because `gateway.ts` is edited.
- Not verifiable without a browser: map drawing with the real worker, hero image rendering and contrast over it, motion timing, focus behaviour in a real browser, 1440 layout. These go to the final report as not verified.

## Performance Considerations

First load excludes the map chunk, the worker chunk and the large live bundle. The two hero images are not preloaded together. Fonts use the latin subset, and only weights in use are imported. Each page chunk is lazy. Label collision runs on `moveend`, not on every frame.

## Security Considerations

All addresses are same-origin and relative. No third-party font, image or script. The radio desk keeps the typed query in memory only. The agents page prints data as text, never as HTML. No device point is drawn below the aggregation rules of the privacy steering file; beacon cells keep their minimum count.

## Dependencies

Existing: React, Vite, MapLibre GL JS 6.x, `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`, `@flatline/catalog-types`, `@flatline/compact`. Added to the web app: `@fontsource/barlow-condensed` (already in `package.json`, uncommitted) and `@flatline/radio` (for the pure desk module). Assets: `public/hero/earth-1920.webp`, `public/hero/earth-808.webp`. No other new package.

## Notes on the brief

- The brief has `--light` and `--watch` the same amber, and `--confirmed` a close warm red. State is therefore carried by outline style and word as well, as the brief requires.
- Seven figures on Overview is met only if the proven counters are the third of three blocks; the sheet's figures live inside the sheet.
- The gateway's parser is `answerQuery` in `packages/compact`, which is already pure. Only the input-size check in `gateway.ts` used `Buffer`. The change in `apps/radio` is therefore small.
