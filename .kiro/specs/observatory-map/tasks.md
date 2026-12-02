# Implementation Plan: Observatory Map

## Overview

The plan builds the observatory map bottom-up: the shared `packages/catalog-types` package and its validator, a hand-written Test_Bundle, the pure logic (scrubber, fill opacity, rail order, time labels, word rule, witness precedence), the Figure component, the CSS tokens, the router and contexts, the pages, the rail, panel, charts and time bar, the lazy map chunk, the theatre assembly, the static checks, the build script, the manual checklist and a final verification task.

Language: TypeScript (strict, ES modules, Node 24), as fixed by the design and the `tech` steering.

Scope fence. Only these paths may be written: `packages/catalog-types`, `apps/web`, `.kiro/specs/observatory-map`, and the lines of the root `package.json` named in task 1. These are off limits: `packages/engine`, `packages/adapters`, `scripts/`, `mcp/`, the `detection-engine` spec, the root `vitest.config.ts`, `eslint.config.ts`, `tsconfig*.json`, and `reference/` (read-only). Engine and adapter symbols are used through type-only imports and through the exported `WITNESS_REGISTRY`.

State of the inputs, checked when this plan was written:

- `catalog/` and `validation/` exist and are empty. The build must succeed without `catalog/index.json`, any bundle or `validation/scoreboard.json`, print that they are missing, and the pages show "No replay has been built yet" and "No scoreboard has been built yet", in plain words (Requirements 4.6, 18.11, 22.7, 22.8).
- `docs/METHOD.md` does not exist yet. The build writes the method text from it when present and records "not available" when absent. `docs/SOURCES.md` exists and is the input of the credit lines and terms.
- `reference/events.json`, `reference/iberia-witnesses.json` and `reference/onsets-verified.json` exist and feed the Test_Bundle.
- `packages/adapters` exports `WITNESS_REGISTRY` (entries with `id`, `kind`, `signals`, `creditLine`, `maxAgeSeconds`, `storable`). It has no display name, terms text or owner link. Those come from the generated `sources.json` (task 27), with "Terms not on record" as the fallback.
- The engine exports `Zone`, `FamilyId`, `Fact`, `Certainty`, `Unit`, `ZoneResult` and `Level` as types. It has no `Headline` type, so `ScoreboardHeadline` is defined in `packages/catalog-types`.
- The `apps/web` tsconfig compiles to `apps/web/dist`. The Vite output therefore goes to `apps/web/dist/site`, so the two never clean each other.

Test running. Tests that need a DOM start with the docblock `// @vitest-environment jsdom`. The authoritative run is `npm run test -w @flatline/web` (its own config, jsdom, aliases to engine and catalog-types sources). The root `npm test` also picks up the `.test.ts` files.

Task count: 29 top-level tasks. Each has its tests inside it. Property tests are separate sub-tasks, are required (not marked optional) and follow the design property numbers.

## Tasks

- [x] 1. Install the full dependency set once and scaffold the two packages
  - Edit the root `package.json` in two places only: add `"packages/catalog-types"` to `workspaces` (next to `packages/engine`), and add scripts only if missing. `test`, `lint`, `typecheck` and `build` already exist, so none is added.
  - Create `packages/catalog-types/package.json` (`@flatline/catalog-types`, private, `type: module`, `sideEffects: false`, `main` and `exports` to `./dist/index.js`, dependency `@flatline/engine: "*"`), `tsconfig.json` (same shape as the engine's, with a reference to `../engine`) and `src/index.ts` (empty export).
  - Write `apps/web/package.json` by hand with every dependency of the design's Dependency plan, using the current range from `npm view <name> version`: dependencies `react`, `react-dom`, `maplibre-gl`, `world-atlas`, `topojson-client`, `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`, `@flatline/catalog-types`, `@flatline/engine`, `@flatline/adapters`; devDependencies `vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`, `@types/topojson-client`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`. Do not repeat `vitest` or `fast-check`. Add web scripts `dev` (`vite`), `build` (`tsc -b && vite build && node build/post-build.ts`, the file arrives in task 27), `test` (`vitest run --config vitest.config.ts`) and `typecheck:tools`.
  - Create `apps/web/tsconfig.json` (add `"jsx": "react-jsx"`, `lib` `ES2022`, `DOM`, `DOM.Iterable`, `types: ["vite/client"]`, a reference to `../../packages/catalog-types`), `apps/web/tsconfig.tools.json` for `vite.config.ts`, `vitest.config.ts` and `build/*.ts` (noEmit), `apps/web/vite.config.ts` (React plugin, `build.outDir` `dist/site`, `manualChunks` for `vendor-react` and `vendor-maplibre`), `apps/web/vitest.config.ts` (jsdom, include `src/**/*.test.{ts,tsx}` and `src/**/*.property.test.{ts,tsx}`, aliases of `@flatline/engine` and `@flatline/catalog-types` to their `src/index.ts`, `setupFiles`), and `apps/web/src/test-support/setup.ts` that imports `@testing-library/jest-dom/vitest`.
  - Run `npm install` once from the repository root. No later task runs `npm install` or edits a dependency list. If a later task needs a package that is missing, that is a defect of this task.
  - Add `apps/web/tsconfig.json` and the new package to the root build only through `apps/web`'s `references`. Do not edit the root `tsconfig.json`.
  - Tests: `apps/web/src/test-support/setup.test.tsx` renders `<p>ok</p>` with Testing Library under jsdom and asserts `toBeInTheDocument`. `packages/catalog-types/src/index.test.ts` imports the package entry. `npx tsc -b apps/web` succeeds.
  - _Requirements: 2.7, 11.7, 22.1, 24.13_

- [x] 2. Define the shared types and the scoreboard reader in `packages/catalog-types`
  - Create `src/types.ts` with exactly the shapes of the design's Data Models: `BundleKind`, `VerifiedAccount`, `BeaconCell`, `WitnessSeriesPoint`, `WitnessSeries` (with `rawPoints: … | null`, `ownerUrl`, `creditLine`), `FamilyCounterBin`, `ReplayBundle`, `CatalogEntry`, `CatalogIndex`, `ScoreboardHeadline`. Re-export `Zone`, `Bin`, `FamilyId`, `ZoneResult`, `Fact`, `Certainty`, `Unit` as type-only from `@flatline/engine`. Use `import type` only.
  - Check which of these names the engine exports (`Bin` may be absent). Define a local `Bin = number` alias in `types.ts` if it is, and document why.
  - Create `src/scoreboard.ts` with the pure `readScoreboardFile(input: unknown)` returning `{ ok: true; value } | { ok: false; path }`. It checks the top-level `headline` object, each headline field (a Fact, `"not run"`, `"not defined"`, boolean, string or number), and the presence of the detection rows, ablation rows, control accounting and credit lines the page reads. It never throws.
  - Export everything from `src/index.ts`. The package has no runtime import of the engine.
  - Tests: `src/types.test.ts` uses `expectTypeOf` to pin the fields of `ReplayBundle` and `CatalogEntry`. `src/scoreboard.test.ts` covers a valid file, a missing `headline`, `"not run"` and `"not defined"` kept as strings, and the JSON values `null`, `42`, `"x"`, `[]`.
  - _Requirements: 5.1, 5.2, 5.3, 5.11, 18.1, 18.5, 18.11_

- [x] 3. Write the Bundle_Validator
  - [x] 3.1 Implement `validateReplayBundle` and `validateCatalogIndex` in `packages/catalog-types/src/validate.ts`
    - Both take `unknown` and return `{ ok: true; value } | { ok: false; path }`. They never throw, including on `null`, numbers, strings, arrays and deeply nested objects (guard recursion depth).
    - Check the envelope and only the fields the interface reads: `id`, `kind` (`"recorded"` or `"simulation"`), `name`, `zones`, `zoneTimeZones` (an entry per Zone, each a valid IANA name checked with `Intl.DateTimeFormat`), `timeZone`, `bins` (ascending, evenly spaced; no number of Bins and no Bin length is assumed), the keys of `results`, `hindsight`, `series`, `beaconCells`, `familyCounts`, `creditLines`, `verifiedAccount`. Do not check the nested content of a ZoneResult beyond the fields the interface reads.
    - Reject a `name` that contains `blackout` or `power outage` in any letter case, in bundles and in catalogue entries. Reject a Beacon_Cell with no `family` or with `cellSizeKm` below 100. Reject a Series with no `sourceId`, `retrievedAt` or `certainty`.
    - Return the path of the first failing field in a fixed check order, written as a comment above the function.
    - Tests in `validate.test.ts`: one valid bundle accepted; one test per missing or malformed field (missing `zoneTimeZones` entry, non-IANA entry, Beacon_Cell without `family`, `cellSizeKm` 99, `name` with "Blackout" and "POWER OUTAGE", `kind` missing and `kind` unknown, Series without source, retrieval time and certainty); the fixed list `null`, `42`, `"a string"`, `[]`, `[[[]]]`, `{}`; the catalogue index with an empty `events` list accepted.
    - _Requirements: 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.13, 15.4, 16.6, 24.8_
  - [x] 3.2 Write property test for the validator
    - File `packages/catalog-types/src/validate.property.test.ts`, fast-check, at least 100 runs, using `fc.jsonValue()` and mutated valid bundles.
    - **Property 9: The Bundle_Validator never throws, and returns the path of the first failing field**
    - **Validates: Requirements 5.9**

- [x] 4. Hand-write the Test_Bundle and its simulation variant
  - Read `reference/iberia-witnesses.json`, `reference/events.json` and `reference/onsets-verified.json` (read-only) and write `apps/web/src/test-support/iberia-test-bundle.ts` by hand. Header comment: hand-written test data, source files named. `name` is `"Iberian event (test data)"`, `kind` `"recorded"`, `timeZone` `Europe/Madrid`, and `zoneTimeZones` taken from `reference/zone-time-zones.json` (read-only; shape `{ description, zones: { <ISO code>: <IANA name> } }`; `ES` is `Europe/Madrid`, `PT` is `Europe/Lisbon`), with an entry for every Zone of the bundle.
  - The Test_Bundle alone is built with at most 12 bins of 5 minutes around `assumedOnsetUtc` 2025-04-28T10:33:00Z. Take counted values (devices, reporting before and after, silent share) from the reference files. Mark every ZoneResult as test data in a comment. Build ZoneResults with the engine's `ZoneResult` type so a drift in that type fails `tsc`.
  - Contents required by Requirement 23.3: Zones at `none`, `watch` and `confirmed`; a Hatched_Zone with note "No witnesses here"; a Hatched_Zone with empty `witnesses.used` and no note; a Zone with a non-empty `disagreements`; a Zone with a provisional Bin; a Zone with no shape in the country file (a code `countries.geo.json` will not hold); one Family with `rawPoints: null`; a Beacon_Cell set of at least 100 km cells; `familyCounts` with one Bin that lacks the `silent` Fact; a `verifiedAccount` with `verdict` `match` and one variant with `differs`. Neither "blackout" nor "power outage" appears in the bundle, except inside a Kind_Label of an electrical Zone and inside the quote of the verified account.
  - Write `iberia-test-bundle.simulation.ts` that spreads the first export and sets `kind: "simulation"` and a name that still holds "test data".
  - Write `apps/web/src/test-support/test-catalog.ts` with a `CatalogIndex` of both bundles, and a `test-scoreboard.ts` with a minimal valid Scoreboard_File (marked test data) for later page tests.
  - Nothing outside test files may import `test-support`. Vite does not bundle it because no application module imports it.
  - Tests: `iberia-test-bundle.test.ts` runs `validateReplayBundle` on both variants (accepted), asserts each coverage item of Requirement 23.3 by querying the data, asserts the simulation variant differs only in `kind` and `name`, and asserts the word rule on the bundle's own strings.
  - _Requirements: 23.1, 23.2, 23.3, 23.4, 23.5, 14.10, 24.8_

- [x] 5. Scrubber position functions and fill opacity
  - [x] 5.1 Implement both pure functions with example tests
    - `apps/web/src/timebar/scrubber.ts`: `binToPosition(index, bins, trackWidth)`, `positionToBin(position, bins, trackWidth)`, and `stepBin(index, binCount, key)` for left, right, Home and End. `bins` is the bundle's Bin list, so Bins of uneven width are placed by their time. Unrounded positions are floating point and `positionToBin(binToPosition(i)) === i`. For whole-pixel positions `positionToBin` never decreases as the position grows and reaches every Bin when the track has at least as many pixels as there are Bins. `stepBin` moves exactly one Bin for left and right, whatever the width. One Bin gives position 0 and index 0. A zero track width does not divide by zero.
    - `apps/web/src/map/style.ts` (created here, pure part only, `import type` from `maplibre-gl` and no runtime import of it): `fillOpacity(level, litShare)` returning `0.15 + 0.85 × litShare` for `none` and `watch` and `null` for `confirmed` (no fill, not opacity 0), and `litShareOf(fusedDarkShare)` returning `1 − value` clamped to 0 and 1.
    - Example tests: `scrubber.test.ts` (first, last, middle Bin, one Bin, width 0, key steps stay in range) and `style.test.ts` (opacity at 0, 0.5, 1; `null` at confirmed; the 0.15 floor).
    - _Requirements: 7.3, 7.4, 10.6, 10.12, 10.13_
  - [x] 5.2 Write property test for the scrubber round trip
    - File `apps/web/src/timebar/TimeBar.property.test.ts`, on the real `scrubber.ts` functions, Bin counts 1 to 500, track widths including ones that are not a multiple of the Bin count minus one, and uneven Bin spacing. Check the identity on unrounded positions. Check on whole-pixel positions that `positionToBin` never decreases as the position grows and lands on every Bin when the width in pixels is at least the number of Bins. Check that `stepBin` moves exactly one Bin at any width.
    - **Property 7: Scrubber position and Bin index convert back and forth without loss**
    - **Validates: Requirements 10.6**
  - [x] 5.3 Write property test for the fill opacity
    - File `apps/web/src/map/style.property.test.ts`, on the real `fillOpacity`: both values within 0.15 and 1 and non-decreasing for `a <= b` at `none` and `watch`, and no fill at `confirmed` for every share.
    - **Property 1: Fill opacity is bounded and monotonic in lit share, with no fill at confirmed**
    - **Validates: Requirements 7.3, 7.4, 7.5**

- [x] 6. Rail ordering, Hatched_Zone predicate and Level words
  - [x] 6.1 Implement the pure snapshot logic with example tests
    - `apps/web/src/rail/order.ts`: `isHatched(result | undefined)` (empty `witnesses.used`, non-null `note`, or no ZoneResult for the Bin), `levelWord(level)` ("Quiet", "Watch", "Confirmed"), `hatchedText(note)` ("No witnesses here" when the note has that text, otherwise "No data"), `buildRailSnapshot(bundle, bin)` and `orderRail(snapshots)`: non-hatched Zones by Level (`confirmed`, `watch`, `none`), then descending probability, then Zone code; every Hatched_Zone after them by Zone code. The sort is a total order, so the result does not depend on the input order.
    - The trace helper `lastSixHours(bundle, zone, bin)` returns only the real-time Bins that exist, at most six hours back, never from the hindsight map, and a text summary with the first, last and lowest value.
    - `shapeMissing(zone, countryCodes)` marks a Zone without a shape.
    - Example tests: `order.test.ts` with one case per Level, ties on probability, hatched placement, a Zone with no ZoneResult for the Bin, fewer than six hours of history.
    - _Requirements: 7.8, 7.11, 7.15, 9.1, 9.3, 9.4, 9.5, 9.10, 14.4, 14.5_
  - [x] 6.2 Write property test for the order
    - File `apps/web/src/rail/order.property.test.ts`: any permutation of generated snapshots gives the same order, and the order obeys the key sequence.
    - **Property 6: Rail order is stable under permutation of its input, and a Hatched_Zone shows no level, probability or trace** (ordering clause)
    - **Validates: Requirements 9.1, 9.2**

- [x] 7. Time label function
  - [x] 7.1 Implement the label function with a hand-written table
    - `apps/web/src/time/labels.ts`: `utcLabel(epochSeconds)` giving `10:33 UTC`, `zoneLabel(epochSeconds, ianaZone)` giving `10:33 UTC (12:33 Europe/Madrid)`, and `isoToEpoch(value)`. The local offset comes from a small hand-written rule table for `Europe/Lisbon` (UTC+0, summer UTC+1), `Europe/Madrid` (UTC+1, summer UTC+2) and the zones of the Test_Bundle and catalogue, with the European summer-time rule (last Sunday of March 01:00 UTC to last Sunday of October 01:00 UTC). For a zone outside the table it falls back to `Intl.DateTimeFormat` and the test marks that branch separately. The tested path never uses `Intl`.
    - Example test `labels.test.ts`: a hand-written table of instants and expected strings with Lisbon and Madrid, one instant on each side of the March change and one on each side of the October change, the iberia onset (`10:33 UTC (12:33 Europe/Madrid)`), and a midnight crossing. The expected strings are literals, never produced by the function or by `Intl`.
    - _Requirements: 14.8, 14.9, 10.14_
  - [x] 7.2 Write property test for the time label
    - File `apps/web/src/time/labels.property.test.ts`: the UTC part equals hand-written arithmetic over epoch seconds, and the local part equals a hand-written rule of the European summer-time change, for generated instants in Lisbon and Madrid.
    - **Validates: Requirements 14.9, 24.7**

- [x] 8. Word rule helpers and witness precedence
  - Create `apps/web/src/copy/copy.ts` with every fixed string of the design's "Every zone state and its exact words" table as named constants (Simulation_Label, "Live feed not connected in this build", "Replay a recorded event", "Page not found", "No replay with this id", "Replay catalogue unavailable", "No replay has been built yet", "No scoreboard has been built yet", "This replay file is not valid", "Scoreboard not built", "Map unavailable in this browser", "Terms not on record", "Raw series not stored here", "No hindsight result for this bin", "Not drawn on the map: no shape", the legend line, "Magnitude not available"). No constant holds "blackout" or "power outage", a figure or a date.
  - Create `apps/web/src/copy/word-rule.ts`: `findForbiddenWords(root: Element | string)` returns every occurrence of "blackout" or "power outage" (any letter case) that is not inside an element with `data-verbatim="kind-label"` or `data-verbatim="quote"`, and `Verbatim` helper components `KindLabel` and `Quote` that render the text exactly as given with the marker.
  - Create `apps/web/src/panel/view-model.ts` with pure functions: `witnessStatus(family, witnesses)` returning the first match in the order "unreachable", "stale", "no baseline", "baseline too short", "no spread", "used"; `kindWording(result)` ("Cause undetermined" when `kind` is `undetermined`, otherwise `kindLabel` verbatim, `null` at Level `none`); `magnitudeWording(result)` returning "Magnitude not available" followed by `magnitudeMissingReason` exactly as the engine gives it, with no mapping to words (null when a magnitude exists); `attributionView(result)` ("Not decided yet" when `decidedAt` is null, nothing at Level `none`); `disagreementView(result)` with no average.
  - Tests: `word-rule.test.tsx` (a forbidden word in plain copy is found; the same word inside `KindLabel` and `Quote` is not; case variants), `copy.test.ts` (no constant holds a forbidden word, a digit or an exclamation mark), `view-model.test.ts` (one case per status word, precedence when a Family is in two lists, one per kind, magnitude missing with and without a reason (reason passed through unchanged), "Not decided yet", no attribution at `none`).
  - _Requirements: 12.1, 12.2, 11.19, 13.3, 13.5, 13.6, 14.1, 14.2, 14.3, 14.10, 14.11, 14.12_

- [x] 9. Figure component
  - [x] 9.1 Implement `Figure` with example tests
    - `apps/web/src/figure/Figure.tsx` with the `FigureProps` of the design (`mode` injected, never read from `import.meta.env` inside the component), `findMissingField`, and `toInstant(value: Bin | string)` so epoch seconds and ISO 8601 give the same instant. It renders value, unit, a source chip as text built from `sourceId` and the `creditLine` of `WITNESS_REGISTRY` (no logo, no raw id), the observation time in UTC, the Certainty_Label, and the words "provisional" and "hindsight" (in that order when both are set). The root carries the mono font and `font-variant-numeric: tabular-nums` through a CSS class.
    - Development mode throws `Figure is missing required field: <field>`. Production mode renders "Figure withheld: source missing" in place of the value and calls `console.error` with the same message.
    - Add `formatProbability(x)` ("0.93", no interval), `formatInterval(value, low, high)` ("0.15 (0.11 to 0.19)") and `formatCount` (thousands separator) in `apps/web/src/figure/format.ts`. Figures that show a probability never take an interval.
    - Example tests `Figure.test.tsx`: all render parts present, ISO and epoch inputs give the same text, provisional, hindsight and both, the dev throw and the production text for one case each, the "no logo" check (no `img`).
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 14.6, 14.7_
  - [x] 9.2 Write property test for the required fields
    - File `apps/web/src/figure/Figure.property.test.tsx` (jsdom docblock): generated `FigureProps` with an empty `sourceId`, a missing `certainty` or a `certainty` outside the four labels. In one run per value, `mode: "development"` throws an error naming the field and `mode: "production"` renders the withheld text and logs, with no throw.
    - **Property 2: Figure component enforces its required fields per injected mode**
    - **Validates: Requirements 1.5, 1.6, 1.7, 24.5**

- [x] 10. CSS tokens, fonts and base styles
  - Create `apps/web/src/styles/tokens.ts` (the nine tokens of the `design` steering as one constant object, the only place hex values are typed besides `tokens.css`) and `apps/web/src/styles/tokens.css` (`:root` with those custom properties, plus `--font-sans`, `--font-mono`, the 13, 15, 20 and 32 px sizes). Create `base.css`: night background, `--ink` text, visible focus outline, 44 px hit targets on `(pointer: coarse)`, `[data-reduced-motion="true"] * { transition: none }`, and `@media (prefers-reduced-motion: reduce)` removing every transition. No gradient, no glow, no backdrop filter, no `animation`, no size above 32 px.
  - Create `apps/web/src/styles/fonts.ts` importing `@fontsource/ibm-plex-sans/400.css`, `600.css` and `@fontsource/ibm-plex-mono/400.css`. No `<link>` or `@import` of a remote URL.
  - Create `apps/web/src/styles/contrast.ts` (pure WCAG relative-luminance and contrast ratio) and `apps/web/src/styles/pairs.ts` listing every text and background token pair the stylesheets use (`--ink` on `--night`, `--ink` on `--panel`, `--ink-soft` on `--night`, `--ink-soft` on `--panel`, `--light` on `--night`, `--confirmed` on `--night`, `--watch` on `--night`, `--stale` on `--night` for text use if any).
  - Tests: `contrast.test.ts` checks the function against two hand-computed ratios (black on white is 21, equal colours is 1). `tokens.test.ts` parses `tokens.css` and asserts it equals `tokens.ts` token by token, and that every pair of `pairs.ts` is at least 4.5:1 (Requirement 20.6). Where a pair fails, change the pair's use in the stylesheet, never the steering colour. `base.test.ts` reads the CSS text and asserts no `gradient`, `box-shadow`, `backdrop-filter`, `animation` or font size above 32 px.
  - _Requirements: 1.4, 20.4, 20.5, 20.6, 20.7, 20.8, 20.11, 21.3, 22.1_

- [x] 11. Router, navigation and application shell
  - Create `apps/web/src/router/match-route.ts` (pure `matchRoute(pathname, catalogIndex | null)` with the `Route` union of the design; unknown paths give `not-found`; `/replay/<id>` gives `theatre` before the index loads and `no-such-replay` after it loaded without that id; trailing slashes tolerated), `Router.tsx` (state from `window.location`, `popstate`, `navigate` with `history.pushState`, `Link` component that handles clicks without a page load and keeps modified clicks native), and `cinema.ts` (`isCinema(search)` true only for `?cinema=1`; every other parameter ignored).
  - Create `NavBar.tsx` (five links, keyboard reachable, `aria-current` on the active page), `App.tsx` (shell, page root class `cinema` from `isCinema`, navigation hidden by CSS alone in `cinema.css`), `main.tsx` (the only caller that passes `mode: import.meta.env.DEV ? "development" : "production"`, imports fonts and tokens), `index.html` at `apps/web/index.html`.
  - Create `apps/web/src/pages/` with one small placeholder component per route (`HomePage`, `ReplayCataloguePage`, `TheatrePage`, `ScoreboardPage`, `SourcesPage`) and the real `NotFoundPage` and `NoReplayPage` ("Page not found", "No replay with this id", with the links of Requirements 2.4 and 2.5). Each later page task replaces only its own file.
  - Create `apps/web/src/map/MapSlot.tsx`: `React.lazy(() => import("./Map"))` inside `Suspense` and its own error boundary rendering "Map unavailable in this browser", plus a temporary `map/Map.tsx` default export that renders an empty `div`. Task 23 replaces `Map.tsx`. The Rail, nav and text never import `maplibre-gl`.
  - Tests: `match-route.test.ts` (all five routes, not-found, before and after the index, trailing slash, query string ignored), `Router.test.tsx` (link click changes the view and history length, back and forward restore the view, no full reload), `NavBar.test.tsx` (five links, tab order, active page), `cinema.test.ts` (`?cinema=1` only; `?assemble=1` and `?cinema=0` are ignored), `App.test.tsx` (cinema class set on the root).
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 6.9, 17.1, 17.5_

- [x] 12. Loaders and contexts
  - [x] 12.1 Implement the three loaders and the contexts with example tests
    - `apps/web/src/data/loaders.ts`: `loadCatalogIndex`, `loadBundle(path)`, `loadScoreboard`, each `(fetchImpl) => Promise<{ ok: true; value } | { ok: false; reason }>` that fetches only same-origin relative URLs (`catalog/index.json`, `catalog/<file>`, `validation/scoreboard.json`), runs `validateCatalogIndex`, `validateReplayBundle` and `readScoreboardFile`, and never throws past its boundary (HTTP errors, JSON parse errors and validator failures all become `{ ok: false, reason }`; the validator's `path` is carried in `reason`).
    - `CatalogContext.tsx`, `ScoreboardContext.tsx` (loaded once per session, failure stored in state, so one broken input never blanks the app), and `BundleContext.tsx` with `{ bundle, selectedBin, selectedZone, beaconLayersOn, hindsightOn, reducedMotion }` and the actions `setSelectedZone`, `setSelectedBin`, `setBeaconLayer`, `setHindsight`. Initial `selectedBin` is `bins[0]` and `selectedZone` is `null`. Read `prefers-reduced-motion` once at mount and set `data-reduced-motion` on `<html>`. There is no `assemblyState`.
    - Wire the providers into `App.tsx` and let `TheatrePage` placeholder read `loadBundle` through the catalogue entry's `bundlePath`.
    - Example tests: `loaders.test.ts` with a fake `fetch` (valid, 404, invalid JSON, validator failure shows the path, network error), asserting that every requested URL is relative. `BundleContext.test.tsx` (initial state, bin change keeps the selected zone, hindsight toggle does not change the real-time read).
    - _Requirements: 4.5, 5.4, 5.10, 18.11, 22.2, 21.3_
  - [x] 12.2 Write property test for selection sync
    - File `apps/web/src/data/BundleContext.property.test.tsx`: for generated Zone lists and any Zone of the list, selecting through the Map handler and through the Rail handler gives the same `selectedZone`, and the panel is open afterwards (the panel is open exactly when `selectedZone` is not null).
    - **Property 3: Selecting a zone on the Map or in the Rail selects the same zone in both**
    - **Validates: Requirements 7.12**

- [x] 13. Home page and replay catalogue page
  - Replace `pages/HomePage.tsx`: `MapSlot` in bare-land mode, the text "Live feed not connected in this build", one sentence that states why no zone is drawn ("No zone is drawn because this build reads no live source."), the link "Replay a recorded event" to `/replay`, the "Made with Natural Earth" credit, and the Time_Bar text "Live feed not connected in this build" in place of a scrubber. No "All quiet" text, no Level, no probability, no Family_Counter, no replay count.
  - Replace `pages/ReplayCataloguePage.tsx` and add `catalogue/CatalogueRow.tsx`: one row per `CatalogEntry` with name, Zone codes, onset in UTC with the local time of the first affected Zone's `zoneTimeZones` entry (`zoneLabel`), the verdict, the label `reference` rendered through `Figure`-style certainty text, and the Simulation_Label beside the name of a simulation. The row is a link to `/replay/<id>`. "Replay catalogue unavailable" plus the reason when the index failed, "No replays in this build" when `events` is empty. Verified onset is labelled "Verified onset", or "Assumed onset" when `verifiedOnsetUtc` is null.
  - Tests: `HomePage.test.tsx` (all fixed texts, link target, no "All quiet", no digit sequence that looks like a count of replays, no Level word), `ReplayCataloguePage.test.tsx` with the test catalogue (rows, local time of the first Zone, simulation label on the simulation row only, row activation navigates, failure text with reason, empty text, nav still present, no count anywhere).
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 6.11, 10.17, 16.5_

- [x] 14. Scoreboard page
  - Replace `pages/ScoreboardPage.tsx` and add `scoreboard/HeadlineFigures.tsx` and `scoreboard/ScoreboardTable.tsx`. Every number of `headline` renders through `Figure` with the unit, source and certainty read from its Fact. A rate with `isUpperBound` true is labelled "95 % upper bound". A rate with `boundedNotVerified` true shows "bounded but not verified". A field equal to `"not run"` or `"not defined"` renders that string and never 0. The control zone-hours sit next to every false-alarm rate. `gateStatus` and `settingsHash` are shown. After the headline: detection rows, ablation rows and control accounting. Then the two method paragraphs and a link to `docs/METHOD.md`, both read from the generated `method.json` (task 27), then the credit lines of the Scoreboard_File.
  - "No scoreboard has been built yet" when the file is absent, and "Scoreboard not built" plus the reason when it fails `readScoreboardFile`, with no figure from any other source in either case. When `method.json` is absent or says "not available", show one line stating that and keep the link to `docs/METHOD.md`, and no typed paragraph.
  - No scoreboard figure is typed in a component or a string.
  - Tests: `ScoreboardPage.test.tsx` with the test scoreboard: headline order and Figure parts, upper-bound label, bounded-not-verified words, "not run" and "not defined" shown without a zero, zone-hours next to each false-alarm rate, gate and hash, tables, method link, credits, the failure state, and a scan asserting the source of `apps/web/src/scoreboard/` holds no digit literal in copy.
  - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9, 18.10, 18.11, 18.12, 1.11_

- [x] 15. Sources page
  - [x] 15.1 Implement the page with example tests
    - Replace `pages/SourcesPage.tsx` and add `sources/WitnessRow.tsx`. The page lists every entry of `WITNESS_REGISTRY` (one row each): the display name and terms text and owner link from the generated `sources.json` (type `SourcesFile` in `apps/web/src/sources/types.ts`, produced by task 27), the credit line of the registry entry exactly as written, and "Recorded here" or "Not stored here" from the entry's `storable` flag. It also shows "Made with Natural Earth" and the ISC notice of `world-atlas`. No logo.
    - A row whose entry has no credit line or no terms text shows "Terms not on record" and the page logs the entry id with `console.error`. When `sources.json` is missing the page still renders one row per registry entry with that fallback.
    - Tests: `SourcesPage.test.tsx` with the real registry and a small `sources.json` fixture (one row per entry, credit line equals the registry string, storable wording, Natural Earth and ISC lines, no `img` element, fallback text and logged id).
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5_
  - [x] 15.2 Write property test for the row fallback
    - File `apps/web/src/sources/SourcesPage.property.test.tsx`: for generated arrays of registry-like entries (empty or missing credit line or terms), the page renders exactly one row per entry, and a row without credit line or terms shows "Terms not on record".
    - **Property 11: Every registry-like entry produces exactly one row, with a fallback for missing terms**
    - **Validates: Requirements 19.1, 19.5**

- [x] 16. Rail component
  - [x] 16.1 Implement `Rail` and `MiniTrace` with component tests
    - `apps/web/src/rail/Rail.tsx`, `RailRow.tsx`, `MiniTrace.tsx`. A list with the role and labels of a list. Each non-hatched row: Zone name, Level_Word, the probability through `Figure` with no interval, a six-hour trace (hand-written SVG, gaps for null points) with a text summary (first, last, lowest value). A Hatched_Zone row: name and "No witnesses here" or "No data" only, no Level_Word, no probability, no trace. A Zone with no country shape: "Not drawn on the map: no shape" in the row. Tags "Provisional" and "Recovering" from `provisional` and `episode.recovering`.
    - Rows re-sorted once per Bin change with no animation. Arrow keys move focus, Enter selects through `setSelectedZone`. The Rail reads `BundleContext` only, renders before the map chunk loads and keeps working when the map fails.
    - Component tests `Rail.test.tsx` with the Test_Bundle: the row text of each Level, the hatched rows, the provisional and recovering tags, the no-shape text, arrow and Enter keys, selection updates the context, a Bin change re-orders rows, the trace summary text, no interval next to a probability.
    - _Requirements: 7.11, 7.12, 7.15, 9.1, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 20.10, 24.1_
  - [x] 16.2 Write property test for the rendered rows
    - File `apps/web/src/rail/Rail.property.test.tsx`: for generated Zone snapshots in any permutation, the rendered order is the same, and every Hatched_Zone row shows only its name and "No witnesses here" or "No data".
    - **Property 6: Rail order is stable under permutation of its input, and a Hatched_Zone shows no level, probability or trace**
    - **Validates: Requirements 9.1, 9.2, 9.5, 24.2**

- [x] 17. Chart primitives and the witness charts
  - [x] 17.1 Implement the hand-written SVG charts with example tests
    - `apps/web/src/charts/scale.ts` (one shared time axis: `xOf(bin)` and the Bin range of the bundle), `charts/line-path.ts` (`buildSegments(points)` returning separate path segments that break at every null point, never zero, never the minimum, never interpolated), `charts/summary.ts` (`summarise(points)` with first value, lowest value with its time, last value, ignoring nulls, and "No values" when all are null), `FusedTraceChart.tsx` (fused dark share with its interval band, `--confirmed` while the Level is `confirmed`, `--light` otherwise, a "Hindsight" labelled second trace when the toggle is on and the real-time trace kept beside it, a gap and the text "No hindsight result for this bin" when the current Bin has none), `WitnessChart.tsx` (the dark share of a Family from `series.points`, certainty `inferred`, and `rawPoints` as a second line with its credit line when not null; when `rawPoints` is null one line "Raw series not stored here" with `creditLine` and an `<a href={ownerUrl}>`; no fetch).
    - Every chart marks the current Bin with a vertical line, marks the verified onset (or the assumed onset), and has a text summary whose values render through `Figure`.
    - Example tests: `line-path.test.ts` (a null in the middle gives two segments, leading and trailing nulls, all null gives none), `summary.test.ts`, `WitnessChart.test.tsx` (raw present and absent, summary text, current-Bin line, onset mark, the ownerUrl link, no network call), `FusedTraceChart.test.tsx` (colour per Level, hindsight label, real-time trace kept, the missing-hindsight text).
    - _Requirements: 11.5, 11.6, 11.7, 11.8, 11.9, 11.10, 11.11, 11.12, 11.13, 11.14, 11.15, 11.16, 15.1, 15.2, 20.9_
  - [x] 17.2 Write property test for gaps
    - File `apps/web/src/charts/WitnessChart.property.test.tsx`: for generated point arrays with at least one null, the rendered line has a gap at every null and no drawn value at a null point equals 0, the minimum of its neighbours or an interpolation.
    - **Property 10: A null Series point always draws a gap, never a zero, the lowest value, or an interpolation**
    - **Validates: Requirements 15.2**

- [x] 18. Right panel: headline, fused trace and charts
  - Create `apps/web/src/panel/RightPanel.tsx` and `Headline.tsx`. The panel opens when a Zone is selected and shows in this order: headline, fused trace, one chart per Family on the shared axis, then slots for the sections of task 19, then the credit lines. Headline: Zone name (20 px), Level_Word, `kindWording`, "Recovering" beside the Level_Word when `episode.recovering`, one 32 px figure that is the probability without an interval, the sentence of the `design` steering example (Kind_Label and Level_Word, probability, fused dark share with its interval, number of independent blocks, each number as a Figure), "Open since" with the UTC start time and the local time of the Zone while the episode is open, and "share of witnesses dark" wording, never customers. Magnitude: "Magnitude not available" plus the reason in words when `magnitude` is null, otherwise the Certainty_Label and "calibrated" or "uncalibrated" from `magnitudeCalibration`. The hindsight toggle is a keyboard-operable switch.
  - While the current Bin has `provisional` true every Figure of that Bin is labelled "provisional" and the panel states that it may change as late data arrive. While `note` is "No witnesses here" the panel shows that text and no chart. A Zone with no shape shows "Not drawn on the map: no shape".
  - At 390 px the panel is the lower part of the bottom sheet, after the Rail. Panel width is 420 px on desktop.
  - Tests: `RightPanel.test.tsx` and `Headline.test.tsx` with the Test_Bundle: section order, the headline texts for each Level, an open episode, recovering, provisional, a missing magnitude with each reason, calibrated and uncalibrated, hindsight on and off, the no-witnesses state, no chart for it, no customer count anywhere.
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.17, 11.18, 11.19, 11.20, 11.21, 12.6, 7.15, 24.1, 24.11_

- [x] 19. Right panel: witness status, attribution, engine reading and verified account
  - Add `panel/WitnessStatusList.tsx` (exactly one status word per Family via `witnessStatus`, "the source could not be reached" kept apart from quiet devices, a stale Family drawn with the hatch pattern and never as evidence, baseline kind and number of weeks, supporting blocks and Families as Figures with `inferred`, the disagreement notice naming both Families with both Figures and no average, the routes status "intact", "not intact" or "no data"), `AttributionSection.tsx` (shown at `watch` or `confirmed` only: Kind_Label verbatim through `KindLabel`, the statistic with its lower and upper thresholds, the decision Bin or "Not decided yet", the grid evidence and the routes status, "uncalibrated" when `attributionCalibration` says so, certainty `inferred`), `EngineReadingSection.tsx` and `VerifiedAccountSection.tsx` under two separate headings "Engine reading" and "Verified account". The verified account shows the onset with its verdict, `sourceGrade`, the quote through `Quote` in the source's language with its credit, a link to `sourceUrl`, and the label `reference`. It never states the quote as the cause.
  - Wire the sections into the slots of `RightPanel.tsx` and add the credit lines (the bundle's `creditLines`, exactly as given).
  - Tests: `WitnessStatusList.test.tsx` (one case per status word, a Family in two lists, stale hatched, unreachable sentence, baseline and weeks, disagreement without average, routes status), `AttributionSection.test.tsx` (none at `none`, "Not decided yet", both figures, uncalibrated, the electrical Kind_Label carries `data-verbatim="kind-label"`), `VerifiedAccountSection.test.tsx` (two headings never merged, `quote` marker, link, `reference` label, both a `match` and a `differs` account, the no-precise-source account).
  - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.7, 12.8, 12.9, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 24.11_

- [x] 20. Time bar and playback
  - `apps/web/src/settings.ts` (the one Settings_Module: `PLAY_RATE_MS`, `MAX_BUNDLE_KB_COMPRESSED` = 600 and `MIN_VISIBLE_WIDTH_KM` = 3000, each named only there; create it here if it does not exist yet). `apps/web/src/timebar/TimeBar.tsx` imports `PLAY_RATE_MS` from it. The scrubber is a slider with an accessible name, `aria-valuetext` of the current time label, minimum and maximum; Left and Right move one Bin, Home and End go to the first and last Bin (through `stepBin`). Marks: "Verified onset" with UTC and the local time of the selected Zone's `zoneTimeZones` entry (the first Zone of the Rail order when none is selected); "Assumed onset" when the verified onset is null; both marks when the verdict is `differs`. Shows the current Bin as UTC and local time with the IANA zone name. "Provisional" tag while any ZoneResult of the current Bin has `provisional` true.
  - Play is one toggle button (`aria-pressed`). Timer: one `setTimeout` chain started by an effect (never `setInterval`, never a loop) advancing one Bin per `PLAY_RATE_MS`, stopping and turning Play off at the last Bin. Play at the last Bin stays there. Nothing starts without a user action. The keyboard controls still work under the cinema class.
  - Tests with fake timers, `TimeBar.test.tsx`: Play is a toggle, one Bin per step at `PLAY_RATE_MS`, stops at the last Bin and turns off, does not start by itself, does not loop, Play at the last Bin does not restart, key steps, Home and End, slider role and attributes, the onset marks for `match`, `differs` and null verified onset, the local time follows the selected Zone (Lisbon versus Madrid), the Provisional tag.
  - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.7, 10.8, 10.9, 10.10, 10.11, 10.12, 10.13, 10.14, 10.15, 10.16, 17.4, 21.5, 24.1, 24.10_

- [x] 21. Country shapes: world-atlas build-time conversion
  - Create `apps/web/build/countries.ts` (run with `node build/countries.ts`, no dependency beyond `topojson-client` and `world-atlas`) with pure exported functions and a `main`. Read `world-atlas/countries-110m.json`, convert with `topojson-client` `feature`, re-key every feature by ISO 3166-1 alpha-2 using the committed lookup `apps/web/build/iso-numeric-to-alpha2.json` (numeric id to alpha-2), set the feature property `iso2`, round coordinates to the precision that keeps the file under 400 KB (tuned in code, with a drop of degenerate rings), and write `apps/web/public/countries.geo.json` plus the sibling `countries.geo.meta.json` naming the script, the `world-atlas` version and the lookup file as inputs. A shape with no alpha-2 code is listed in the build log and left out of the file.
  - Wire `node build/countries.ts` into the web `build` and `dev` scripts so the file is regenerated from its inputs and never hand-edited. `apps/web/public/countries.geo.json` is generated output: its meta file carries the header, and the file is written only by this script.
  - If the 110m resolution misses a code the Test_Bundle or the catalogue needs, say so in the build log. Switching to 50m is allowed only when the size stays under 400 KB.
  - Tests: `build/countries.test.ts` (conversion of a three-shape TopoJSON fixture, a shape with an unknown numeric id is logged and omitted, features are keyed by alpha-2, round-off keeps the topology valid, output under 400 KB for the real `world-atlas` input, `ES`, `PT`, `FR`, `CL` present, the meta file names its inputs).
  - _Requirements: 6.3, 6.4, 22.10, 22.11_

- [x] 22. Map style, hatch pattern, projection and per-zone visual state
  - Extend `apps/web/src/map/style.ts` with `buildMapStyle(countrySource, hatchImageDataUrl)`: one `background` layer in the `--night` hex taken from `tokens.ts`, one GeoJSON source `countries` with `promoteId: "iso2"`, the layers `countries-fill`, `countries-stale` (`fill-pattern: "stale-hatch"`), `countries-outline` (`--hairline`, covered zones only), `countries-outline-confirmed` (solid, `--confirmed`), `countries-outline-watch` (dashed, `--watch`), and `beacon-<family>` circle layers over a `beacon-cells` source. No `sprite` key, no `glyphs` key, no `symbol` layer, no URL to another origin.
  - Add `zoneVisualState(result | undefined)` returning `{ hatched, level, litOpacity }` from the real-time ZoneResult only (never the hindsight map; a Zone with no ZoneResult for the Bin is hatched and carries no earlier Level). Add `applyZoneStates(map, states)` using only `setFeatureState`. Add `projectionFor(width)` (`globe` at 900 px or wider, otherwise `mercator`), the `MAX_ZOOM` constant chosen so the visible width at the equator on a 1440 px window is at least 3,000 km (show the arithmetic in a comment), and `drawHatchPattern(canvasFactory)` producing 8 × 8 px diagonal lines in `--stale`, with no PNG asset.
  - Tests: `style.test.ts` (style object has no `sprite` or `glyphs` and no `symbol` layer, every URL in it is relative, the dashed layer is the watch layer, `zoneVisualState` for each Level, a hatched zone has no fill and no carried Level, a Zone with no result is hatched, `projectionFor` at 899 and 900, `MAX_ZOOM` arithmetic with the Web Mercator width formula, hatch drawn into a fake canvas twice gives equal data).
  - _Requirements: 6.1, 6.2, 6.5, 6.6, 6.7, 6.8, 7.1, 7.2, 7.3, 7.4, 7.6, 7.7, 7.8, 7.9, 7.14_

- [x] 23. Map component, beacon layers, HTML labels and error isolation
  - [x] 23.1 Implement the map chunk with component tests
    - Replace `apps/web/src/map/Map.tsx` (default export, the lazy chunk): create the `maplibre-gl` map with `buildMapStyle`, fetch `countries.geo.json` from its own origin, register the hatch image, set the projection once on mount and on a resize across 900 px, set `maxZoom` from `MIN_VISIBLE_WIDTH_KM` of `settings.ts`, and apply zone states when `selectedBin` changes with a transition of at most 200 ms (none when `reducedMotion`). Selecting a zone shape calls the same `setSelectedZone` as the Rail. Mode `bare-land-only` draws every country as Bare_Land and nothing else. A Zone of the bundle with no shape is listed in the Rail only.
    - `map/ZoneLabels.tsx`: names as HTML elements positioned by `map.project`, updated on `move`. Bare_Land has no name. `map/BeaconLayer.tsx`: one layer per Family from `bundle.beaconCells[String(bin)]`, drawing exactly the cells given, at cell centres, with no aggregation, no re-binning, no identifier and no call sign. Layer visibility is a style-layer visibility flip, not a data reload. A fade to the new count once in 200 ms or less, none when `reducedMotion`.
    - Legend line "Zones with no outline are not in this replay" and "Made with Natural Earth" in the map slot. Error isolation: a rejected import, a thrown `new Map`, or no WebGL shows "Map unavailable in this browser" in the map's rectangle only (the boundary of `MapSlot`), and the Rail, panel and Time_Bar keep their state.
    - Tests with a fake map implementing only `setFeatureState`, `addImage`, `setProjection`, `project`, `on`, `getSource`, `setLayoutProperty` (no WebGL, no browser): `Map.test.tsx` (feature states per Bin, Bare_Land untouched, selection calls the shared handler, projection switch, no request to another origin, error boundary text and the Rail still rendering and keeping its selection when the map throws), `ZoneLabels.test.tsx` (labels for covered zones only, none for Bare_Land), `BeaconLayer.test.tsx` (cell set equals the validated input for a Bin; layer toggle flips visibility only).
    - _Requirements: 6.1, 6.2, 6.5, 6.6, 6.8, 6.10, 6.11, 7.1, 7.2, 7.10, 7.12, 7.13, 7.14, 7.15, 8.1, 8.3, 8.4, 8.9, 8.10, 9.8, 24.9_
  - [x] 23.2 Write property test for beacon fidelity
    - File `apps/web/src/map/BeaconLayer.property.test.tsx`: for generated Beacon_Cell arrays of a Bin and Family (cells of 100 km and larger), the set of points handed to the map layer equals the input set exactly, with no cell added, removed or altered.
    - **Property 4: The beacon view draws exactly the cells the bundle provides**
    - **Validates: Requirements 8.1, 8.3**

- [x] 24. Family counters and beacon switches
  - [x] 24.1 Implement `FamilyCounterBar` with component tests
    - `apps/web/src/beacon/FamilyCounterBar.tsx`: one counter per Family for the current Bin, text of the form "6,294 expected, 812 silent", each number through `Figure` from `bundle.familyCounts[String(bin)][family]` (the two Facts), never from a sum of visible cells. A part whose Fact is absent is left out and never shown as zero. The word "connected" is never used. `beacon/LayerSwitches.tsx`: one keyboard-operable switch (`role="switch"`) per Family bound to `setBeaconLayer`; the counter does not change with the switch.
    - Tests `FamilyCounterBar.test.tsx` (full pair, missing `silent`, missing `expected`, both missing, no "connected", thousands separator, counters unchanged when a layer is toggled), `LayerSwitches.test.tsx` (Tab reaches each switch, Space toggles, `aria-checked`).
    - _Requirements: 8.2, 8.5, 8.6, 8.7, 8.8_
  - [x] 24.2 Write property test for counter independence
    - File `apps/web/src/beacon/FamilyCounterBar.property.test.tsx`: for generated Family_Counter records of a Bin and any subset of visible Families, the rendered counter text per Family equals the stored Facts and omits an absent part rather than showing zero.
    - **Property 5: Family counters are independent of which beacon layers are visible**
    - **Validates: Requirements 8.6, 8.7, 8.8**

- [x] 25. Theatre assembly
  - Replace `pages/TheatrePage.tsx` and add `theatre/Theatre.tsx`, `SimulationBanner.tsx`, `NoReplay` branch, `theatre.css`, `cinema.css`. The page loads the bundle through `loadBundle` and the catalogue entry, validates it, and shows "This replay file is not valid" with the failing path and no map on failure, "No replay with this id" when the id is absent, and the same loading state for at most a moment (no spinner animation). On success it provides `BundleContext` and lays out: map across the window, Rail 320 px left, panel 420 px right when a Zone is selected, `FamilyCounterBar` and `LayerSwitches` above the map, Time_Bar at the bottom; at 390 px the map on top and a bottom sheet with the Rail then the panel content in the same order, no horizontal scroll.
  - `SimulationBanner` shows the Simulation_Label ("Simulation. Not a real event.") whenever `bundle.kind` is `simulation`, at 13 px or larger in a pair of at least 4.5:1, on every Theatre screen and also under the Cinema_Class, with no control or query parameter that hides it. The Cinema_Class hides `.rail`, `.right-panel` and `.nav-bar` by CSS rules alone, holds no state, and changes no selection, Bin or playback. Cinema mode shows the clock, the selected Zone's Level_Word and the credit lines. No page links to cinema mode, and Escape removes `?cinema=1` and so leaves it (Requirement 17.6, 17.7).
  - Selecting a Zone anywhere selects it everywhere and opens the panel. The Map shows the real-time ZoneResult only.
  - Tests: `Theatre.test.tsx` with the fake map (loads and validates, invalid bundle text and path with no map, absent id, selection sync across Rail, Map handler and panel, panel opens, the panel and Rail keep working when the map fails, hindsight toggle does not change the map's input), `SimulationBanner.test.tsx` (shown for the simulation variant on every layout and with `?cinema=1`, absent for recorded, no control hides it, size and contrast of its CSS pair), `cinema.test.tsx` (the class set from `?cinema=1`, CSS text hides the three elements, scrubber keys still work, Zone selection and Bin unchanged by the class).
  - _Requirements: 5.10, 7.12, 7.14, 16.1, 16.2, 16.3, 16.4, 17.1, 17.2, 17.3, 17.4, 20.1, 20.2, 24.1_

- [x] 26. Static checks and the word rule over every page
  - [x] 26.1 Implement the source and stylesheet scans as tests
    - `apps/web/src/static-checks/scan.ts` (pure helpers: list files under `apps/web/src` and `apps/web/index.html`, strip comments only where the rule says so) and `static-checks.test.ts` that fails when: any file under `apps/web/src` or its stylesheets holds the word `infinite` or a call to `setInterval` (Requirement 21.6); any URL to a foreign origin appears, other than the link targets of the Witness_Registry, the `sources.json` fixture and the Verified_Account of the test bundles (Requirement 22.3); a literal hex colour appears in `apps/web/src/**/*.ts` and `.tsx` outside `styles/tokens.ts` and the one token CSS file (the CSS token rule of the design, done as a test so `eslint.config.ts` stays untouched); the `fetch` calls in non-test code are anything but same-origin relative URLs; no `document.cookie` write, no analytics or font-service host appears; no emoji code point appears in copy.
    - When `apps/web/dist/site` exists the same URL scan also covers the built output. When it does not exist the test says so in its title and passes on the source scan only; task 27 makes the build run the built-output scan as a gate.
    - Tests of the scanners themselves: each rule has one fixture that must fail and one that must pass, so a broken scanner cannot pass silently.
    - _Requirements: 20.12, 21.1, 21.6, 22.1, 22.2, 22.3, 22.4, 24.13_
  - [x] 26.2 Write property test for the word rule over every page
    - File `apps/web/src/static-checks/word-rule.property.test.tsx`, generating Zones, Levels, Kind_Labels (electrical, internet disruption, undetermined, null), catalogue names, quotes and verified accounts. Render `/`, `/replay`, `/replay/<event>`, `/scoreboard` and `/sources` through the real `App` with the fake map and fake fetch, and assert `findForbiddenWords` returns nothing: every occurrence of "blackout" or "power outage" is inside an element with `data-verbatim="kind-label"` of an electrical Zone or `data-verbatim="quote"`. Include the home page text "Replay a recorded event" and the Test_Bundle name. The property holds with the validator bypassed in the harness.
    - **Property 8: "Power outage" and "blackout" never appear outside an electrical Kind_Label or a quoted Verified_Account, anywhere in the app's own copy**
    - **Validates: Requirements 13.3, 14.10, 24.6**

- [x] 27. Build script: catalogue copy, 404 page, generated text, size budgets
  - Create `apps/web/build/post-build.ts` (run after `vite build`, node 24 type stripping) and helper modules under `apps/web/build/`, each exporting pure functions with a thin `main`:
    - `copy-inputs.ts`: copy `catalog/` and `validation/scoreboard.json` into `dist/site/`. When either is absent, the script completes and prints a line saying which input is missing and what each page will then show ("No replay has been built yet" or "No scoreboard has been built yet"). It never creates a fake file. Both are absent in the repository today, so this branch is the one that runs first.
    - `spa-fallback.ts`: write `dist/site/404.html` with content equal to `index.html`.
    - `generated-text.ts`: write `dist/site/sources.json` (names, credit lines and terms parsed from `docs/SOURCES.md`, with owner links), `credit-lines.json`, and `method.json` (two paragraphs from `docs/METHOD.md`; `{ "available": false }` and a printed note when the file is absent). Every generated file starts with a header naming the script and its inputs (a `_generatedBy` field for JSON). The credit lines are never hand-edited copies. A check fails the build when a registry `creditLine` differs from the line parsed out of `docs/SOURCES.md`.
    - `sizes.ts`: gzip each asset, print the compressed size of each bundle in `dist/site/catalog/` and fail when one exceeds `MAX_BUNDLE_KB_COMPRESSED` of `settings.ts` (600 KB); print the first-load weight (the HTML, `vendor-react`, the app shell chunk, the CSS, and the two fonts above the fold: Plex Sans 400 and Plex Mono 400) with its file list and fail when it exceeds 450 KB; print the total weight of the page with the `vendor-maplibre` chunk and `countries.geo.json` (printed, not gated).
    - `check-dist.ts`: fail when a file from a test folder (`test-support`, `*.test.*`) is in `dist/site`, when the output holds a URL to a foreign origin (same rule as the source scan), or when `countries.geo.json` exceeds 400 KB.
  - Confirm that `vite.config.ts` splits `vendor-react` and `vendor-maplibre`, that the map chunk is a dynamic import, and that the first-load computation excludes it by chunk name.
  - Tests in `apps/web/build/*.test.ts`, each using a temporary directory: 404 equals index, the missing-input messages and success when `catalog/` is empty or absent, a 601 KB bundle fails and a 599 KB bundle passes, the first-load figure excludes the map chunk, a test-folder file in the output fails, a foreign URL fails, the generated files carry their header, `method.json` falls back when `docs/METHOD.md` is absent, the credit-line mismatch fails.
  - _Requirements: 2.8, 5.12, 5.13, 6.9, 22.5, 22.6, 22.7, 22.8, 22.9, 22.10, 22.11, 23.5_

- [x] 28. Manual checklist
  - Write `.kiro/specs/observatory-map/manual-checklist.md`: a table whose rows each name the check, the viewport, the steps and the expected result. Rows: no horizontal scroll at 390 px and at 1440 px on every page (Requirement 20.3); every interactive element has a hit target of at least 44 px on a touch screen (20.8); the home page map, text and replay link are visible without scrolling at 1440 and 390 (3.5); text contrast as drawn on screen for the Rail, panel, Time_Bar and Simulation_Label (20.13); the globe at 900 px and wider and the flat map below it (6.5, 6.6); the hatch is visible on a Hatched_Zone and nowhere else (7.9); the Simulation_Label under `?cinema=1` (16.2); reduced motion removes every transition (21.3); Play never starts alone (10.10). Each row has an empty result column.
  - Tests: `apps/web/src/static-checks/manual-checklist.test.ts` reads the file and asserts that it names Requirements 3.5, 20.3, 20.8 and 20.13, and that every row has a viewport and an expected result.
  - _Requirements: 3.5, 20.3, 20.8, 20.13_

- [-] 29. Final verification
  - Run, in this order, from the repository root: `npm run lint`, `npm run typecheck`, `npm run test -w @flatline/web`, `npm test`, then `npm run build -w @flatline/web`. Run `npx prettier --write` only on the paths this spec touches before the lint run, and fix findings inside those paths only. A lint, type or test failure caused by a file outside the allowed paths is reported, not fixed.
  - Check by reading the output: no `npm install` ran in this task; the build printed the first-load weight below 450 KB, the total weight with the map chunk, the size of each bundle (none, or the empty-catalogue line), the missing `catalog/index.json` and `validation/scoreboard.json` messages, `404.html` equal to `index.html`, and `countries.geo.json` under 400 KB. If the first-load figure is over budget, reduce it inside `apps/web` (font subsets, chunk split) and rerun.
  - Confirm with `git status` that only `packages/catalog-types`, `apps/web`, `.kiro/specs/observatory-map` and the root `package.json` (and its lock file, written by task 1's install) changed, and that `packages/engine`, `scripts/`, `mcp/` and `reference/` have no change.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 22.5, 22.6, 22.8, 24.12, 24.13_

## Notes

- Property-test sub-tasks are required, not optional. There are no optional tasks in this plan, per the instruction that every task has its tests.
- Every task carries its own tests. Property tests live in `*.property.test.ts` (or `.tsx` where they render components) next to the code they test, use fast-check, run at least 100 iterations and start with a comment `// Feature: observatory-map, Property N: <text>`.
- Properties 1 to 11 of the design each have one task. Property 6 has an ordering clause in task 6.2 and a rendered-rows clause in task 16.2. The time-label property of Requirement 24.7 is task 7.2.
- Only task 1 installs packages. The lock file changes there only.
- The `.tsx` tests run through the web package's own Vitest config. The root `npm test` runs the `.test.ts` files and needs `tsc -b` to have run, because `@flatline/catalog-types` resolves to its `dist` there.
- When `replay-catalog` produces the Iberian bundle, replace the Test_Bundle by it (Requirement 23.6). That is outside this plan.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["3.2", "4"] },
    { "id": 4, "tasks": ["5.1", "6.1", "7.1", "8", "10", "21"] },
    { "id": 5, "tasks": ["5.2", "5.3", "6.2", "7.2", "9.1"] },
    { "id": 6, "tasks": ["9.2", "11", "22"] },
    { "id": 7, "tasks": ["12.1"] },
    { "id": 8, "tasks": ["12.2", "13", "14", "15.1", "16.1", "17.1", "20", "23.1", "24.1"] },
    { "id": 9, "tasks": ["15.2", "16.2", "17.2", "18", "23.2", "24.2"] },
    { "id": 10, "tasks": ["19"] },
    { "id": 11, "tasks": ["25"] },
    { "id": 12, "tasks": ["26.1", "26.2", "27", "28"] },
    { "id": 13, "tasks": ["29"] }
  ]
}
```
