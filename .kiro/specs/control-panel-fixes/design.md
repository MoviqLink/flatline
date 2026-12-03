# Control Panel Fixes Bugfix Design

## Overview

The control panel in `apps/web` has six groups of defects (bugfix.md A to F). Three are logic faults with a clear cause: `useLiveBundle` lists its own status in its effect dependencies, so its cleanup cancels every load; `build/countries.ts` copies rings that cross the antimeridian; `Figure` always prints certainty and source. The rest are missing CSS, missing copy and small component changes. The fix is minimal and local. It changes no token, type scale, page order, script, engine, catalogue or dependency. No file passes 150 lines: `Map.tsx` is at 149, so the fit moves to `map/view.ts`, and new theatre rules go in `theatre/theatre-parts.css`. Nothing is committed, the catalogue is not rebuilt and `npm run validate` is not run. No browser is available, so every rule is checked by a jsdom test, a property test or a static CSS check.

Rule 1 of the original brief (nullable `reference` and `ratio`, validator) is done by `live-reading-fixes` and is only covered by regression tests here.

## Glossary

- **Bug_Condition (C)**: the input or state in which a defect shows, one per group (see Bug Details).
- **Property (P)**: the behaviour required when C holds (bugfix.md section 2).
- **Preservation**: behaviour for inputs outside C that must not change (bugfix.md section 3).
- **useLiveBundle**: hook in `pages/overview/useLiveBundle.ts` that loads the large live bundle once.
- **fitPadding**: new pure function in `map/view.ts` that gives the map padding from map width, map height and overlay presence.
- **unwrapRing**: new pure function in `build/countries.ts` that moves a ring across the antimeridian into positive longitudes.
- **value-only**: new `SourcesMode` of `FigureSourcesContext` (`figure/Figure.tsx`) that prints the value and nothing else.
- **Gap rule**: the Sparkline rule in `ui/Sparkline.tsx`: the pen lifts only where the distance between two published values is over twice the smallest distance in the series.
- **Used witness**: a witness listed in `result.witnesses.used` of a bin.

## Bug Details

### Bug Condition

The defects fall into these conditions. C is true when any of them holds.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type PanelInput (a hook mount, a rendered page, a ring, a state file or a CSS rule set)
  OUTPUT: boolean

  RETURN (X.kind = "hookMount"   AND X.enabled AND statusChangesOwnEffectDeps(useLiveBundle))
      OR (X.kind = "theatre"     AND X.width >= 900 AND (X.grid.height = unset OR X.overlay.pointerEvents = "none"))
      OR (X.kind = "mapFit"      AND X.overlay AND X.padding = 48 AND X.width >= 640)
      OR (X.kind = "ring"        AND evenJumpCount(X.ring, 180) >= 2 AND hasNegativeLongitude(X.ring))
      OR (X.kind = "button"      AND X.hasTextAndSpan AND X.display = "inline-flex")
      OR (X.kind = "navigate"    AND X.pathChanged AND X.scrollTop = previousScroll)
      OR (X.kind = "headline"    AND figureCount(X) > 1 AND everyFigureHasCertaintyAndSource(X))
      OR (X.kind = "bin"         AND NOT hasUsedWitness(X.bin))
      OR (X.kind = "sparkline"   AND X.series.hasNull)
      OR (X.kind = "sourcesPage" AND NOT X.sourcesRequestEnded AND logsMissingCredit(X))
      OR (X.kind = "creditLine"  AND containsAngleBrackets(X.text))
      OR (X.kind = "simulation"  AND X.bundle.kind = "simulation" AND X.overlay.text = REPLAY_OPENING)
END FUNCTION
```

### Examples

- `useLiveBundle(true)` under StrictMode: fetch is called, status becomes "loading", the effect reruns, the load is cancelled and the state never reaches "ready". Expected: one fetch and "ready".
- `/history/iberia` at 1440: the sheet grows past the viewport and stretches the map; clicking "Source" in the overlay does nothing. Expected: fixed grid height, scrolling sheet, working link.
- Fiji polygon 1 with longitudes 179.9 and -179.9: the map draws a band across the world. Expected: -179.9 becomes 180.1.
- `<button class="button">Replay a real<span>blackout</span></button>` reads "REPLAY A REALBLACKOUT". Expected: a space.
- Headline: five figures each carry certainty and source. Expected: "Power outage. Confirmed. Probability 0.98. Dark share 0.89 (0.80 to 0.95). 3 independent blocks" then one certainty and one "Source".
- Sparkline `1,null,null,null,2,null,null,null,3` lifts the pen at every null. Expected: one move and two lines. `1,2,null x9,3` gives a second move.
- `/sources` before `sources.json` arrives logs one missing credit line per source. Expected: none until the request ends.
- `ree` credit line "Source: Red Eléctrica de España. Last updated <date>" shows angle brackets. Expected: "Source: Red Eléctrica de España."
- Edge: Antarctica (one jump, around the pole) stays unchanged.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- The validator accepts a grid zone with null `reference` and `ratio` and rejects one with no `demand`; a grid zone with a ratio keeps its bar and percentage (3.1).
- With `enabled` false there is no fetch; a finished load makes no extra fetch; a failed load reports its error as before (3.2).
- A map under 640px wide or with no overlay keeps 48px padding on every side (3.3).
- Rings with no jump or one jump keep the same points (3.4).
- A "replay" bundle keeps the replay legend and its opening line (3.5).
- Engine, reader, Worker, `scripts/`, `catalog/`, `validation/`, `fixtures/`, steering, tokens, fonts, page order, overview zoom and the witness registry are untouched (3.6).
- The two `/sources` tests where `sources.json` never arrives still log (3.7).
- Figures outside the headline sentence and the replay overlay keep certainty and source (3.8).
- Accuracy text other than the events table and the new sentence is unchanged (3.9).
- A bin with a used witness keeps its trace point and two figures (3.10).

**Scope:**
Every input outside the conditions above is unaffected: viewports under 900px for the grid height rules, rings without an even jump count of 2 or more, figures not in the two named places, series with no null.

## Hypothesized Root Cause

1. **Effect dependency (B)**: `useLiveBundle` has `state.status` in its dependency list and `setState({status:"loading"})` changes it, which runs the cleanup (`live = false`) before the promise resolves. Confirmed by reading the file.
2. **Missing CSS (C, E)**: `theatre.css` sets `min-height` and no `height`; `.replay-overlay` has no background and `pointer-events: none`; `chip.css` makes `.button` inline-flex; `base.css` has no `font: inherit` for controls; `card.css` and `hero.css` carry the wrong values. Checked by static CSS tests.
3. **Fit ignores overlay (C)**: `Map.tsx` uses `FIT_OPTIONS` with a constant `padding: 48` and its `resize` listener only calls `setProjection`.
4. **Geometry copied as is (D)**: `roundRing` and `convert` never look at longitude jumps. `LIVE_LEGEND_LINE` is chosen only for `bundle === null`, so `/devices` with a live bundle gets the replay legend.
5. **Figure always prints sources (F)**: `Figure` has two modes only (`inline`, `on-demand`). `segments()` in `rail/MiniTrace.tsx` breaks at every null; the Sparkline reuses that rule.
6. **Loading state (F)**: `SourcesPage` treats an empty list as "missing" before the request ends.
7. **Navigation (E)**: `Router.tsx` `navigate` never calls `window.scrollTo`.

## Correctness Properties

Property 1: Bug Condition - Live evidence loads once

_For any_ mount of `useLiveBundle` with `enabled` true, under StrictMode and after ten re-renders, the fixed hook SHALL call fetch exactly once and reach "ready" (or "failed" on error); with `enabled` false it SHALL NOT call fetch.

**Validates: Requirements 2.3, 2.4**

Property 2: Bug Condition - Map fit follows the overlay

_For any_ map width and overlay flag, `fitPadding` SHALL return 48 on every side when there is no overlay, the width is under 640 or the map is under 640px tall; 488 left and 48 elsewhere from width 960; 368 top and 48 elsewhere between; and the resize handler SHALL refit only when the padding changed.

**Validates: Requirements 2.7**

Property 3: Bug Condition - No band across the antimeridian

_For any_ ring, `unwrapRing` SHALL add 360 to each negative longitude when the ring has an even number (2 or more) of consecutive-point longitude jumps over 180, and SHALL return the ring unchanged for 0 or 1 jumps; point count is always equal; and in the built `countries.geo.json`, RU and FJ SHALL have no consecutive-point longitude jump over 180.

**Validates: Requirements 2.15**

Property 4: Bug Condition - Readable controls, figures and cards

_For any_ `.button` with text and a span, the label SHALL read with a space; _for any_ headline, the first four figures SHALL be value-only and the last SHALL carry one certainty and one source; _for any_ bin with no used witness there SHALL be no trace point and no "Figure withheld"; _for any_ Sparkline series, the pen SHALL lift only where the gap rule holds; _for any_ credit line, no angle-bracket placeholder SHALL be shown.

**Validates: Requirements 2.2, 2.17, 2.21, 2.22, 2.23, 2.24, 2.26**

Property 5: Bug Condition - Replay page in shape

_For any_ window of 900px or more the theatre grid SHALL have a fixed height and a clickable solid overlay; _for any_ simulation bundle the overlay SHALL read `SIMULATION_LABEL` and not the opening line; _for any_ family id the toolbar SHALL show its display name (or the id if unknown) and keep `data-family`.

**Validates: Requirements 2.5, 2.6, 2.8, 2.9, 2.10, 2.11, 2.12, 2.13, 2.14, 2.16, 2.18, 2.19, 2.20, 2.25, 2.27, 2.28**

Property 6: Preservation - Everything outside the defects

_For any_ input where the bug condition does NOT hold (validator input with null reference, disabled hook, narrow or overlay-less map, ring with 0 or 1 jump, replay bundle, figure outside the two named places, bin with a used witness, series with no null), the fixed code SHALL produce the same result as the original code.

**Validates: Requirements 2.1, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10**

## Fix Implementation

### Changes Required

All paths are under `apps/web/` unless noted. Places are found by name.

**A. Grid (`pages/grid/GridPage.tsx`, `copy/pages.ts`)**: export `NO_REFERENCE`; no bar, no percentage and no 0 when `ratio` is null; sort by ratio ascending, nulls last; label "Latest demand"; foot "As of HH:MM UTC" plus source ids; the bar uses `--light`, never `--confirmed`. `packages/catalog-types` is not touched.

**B. Live load**
- `useLiveBundle.ts`: dependencies `[enabled, fetchImpl]` only. A ref guards one load per mount (survives StrictMode double effect and re-renders); the cleanup sets `live = false` only on real unmount. Keep the error report path.
- `LiveSheet.tsx` and `OverviewPage.tsx`: wrapper class `live-sheet` with `scroll-margin-top: 80px` and a `scrollIntoView` call when a zone is selected; `LOADING_EVIDENCE` in `role="status"` above the skeleton.

**C. Replay page**
- `map/view.ts`: export `OVERLAY_WIDTH_PX` 440, `OVERLAY_HEIGHT_PX` 320, `fitPadding(mapWidth, overlay, mapHeight)` and `fitMap(map, bounds, overlay)`. `Map.tsx` calls `fitMap` on load and, on resize, refits only if the padding changed. This keeps `Map.tsx` under 150 lines.
- `theatre/theatre.css` and new `theatre/theatre-parts.css`: grid height `calc(100vh - 64px)` (min 560px), 24px margin, rows auto / 1fr (min 0) / auto / auto; rail and sheet `overflow: auto`; under 900px no fixed height, order overlay, map, rail, time bar, sheet, map `45vh` (min 320px), overlay in flow; toolbar, counters, `.layer-switch`, `.timebar-play`, rail row grid rules; `.replay-overlay` solid `--night` block, 440px, `max-width: calc(100% - 32px)`, padding 12px 16px, 1px `--hairline`, pointer events on. Simulation: `data-kind` on the section, label 36px `box-sizing: border-box`, grid `calc(100vh - 100px)` from 900px.
- `theatre/ReplayOverlay.tsx`: show `SIMULATION_LABEL` when `bundle.kind` is "simulation", else the opening line; "Probability" uses value-only.
- `beacons/FamilyCounterBar.tsx`, `beacons/LayerSwitches.tsx`, `copy/copy.ts`: family-name map ("Internet probes", "Air sensors", "Radio receivers"), unknown id as is, `data-family` keeps the id; counters use "on-demand"; classes `chip layer-switch`, `button timebar-play`.
- `rail/RailRow.tsx`: 2-column layout; source, time and trace words in a visually hidden span.

**D. Maps**
- `build/countries.ts`: export `unwrapRing(ring)`; call it in `roundPolygon` before rounding, for outer ring and holes. Counts the jumps over 180 between consecutive points; for an even count of 2 or more, adds 360 to negative longitudes.
- `map/Map.tsx` and `pages/devices/DevicesPage.tsx`: legend is `LIVE_LEGEND_LINE` when `bundle === null` or `bundle.kind === "live"`; zones sorted by reporting share ascending.

**E. Controls and navigation**
- `styles/chip.css`: `.button` inline-block, min 44px, padding 11px 24px, line-height 20px, centred; not stretched in a column. `styles/base.css`: `button, input, select, textarea { font: inherit; }`.
- `styles/hero.css` (veils, credit, `text-wrap: balance`), `styles/card.css` (`.counters` minimum 150px).
- `router/Router.tsx`: `navigate` scrolls to top when the pathname changes, not when only the query changes.
- `panel/HindsightSwitch.tsx`: classes `chip hindsight-switch`; `chip.css`: `button.chip[aria-checked="true"]` pressed look.

**F. Figures and cards**
- `figure/Figure.tsx`: `SourcesMode` gains `"value-only"`, which prints the value only. A missing source still withholds only in the other modes.
- `panel/HeadlineSentence.tsx`: first four figures value-only; interval bounds `toFixed(2)`; last figure keeps certainty and source; no final full stop.
- `panel/EngineReadingSection.tsx` and `charts/FusedTraceChart.tsx`: a bin with no result or no used witness is no point; engine section prints `NO_FIGURES`.
- `ui/Sparkline.tsx`: new gap rule (smallest distance between published values; lift only above twice that). `rail/MiniTrace.tsx` is unchanged.
- `pages/SourcesPage.tsx`: log a missing credit line only once the request has ended.
- `panel/CreditLines.tsx`: cut the line before "Last updated <" and any other `<...>` placeholder. The registry is unchanged.
- `pages/ScoreboardPage.tsx` and `pages/accuracy/AccuracyCounters.tsx`: events table shows `name` from the catalogue index with `data-event` id; delays "120 s after the onset" / "246 min before the onset" (minutes from 600 s, rounded); "Not detected"; the sentence of rule 2.28 is built from `headline` of the committed `validation/scoreboard.json`, with the second sentence replaced by the false-blackout figure when it is not 0.

## Testing Strategy

### Validation Approach

Write the tests that express each bug condition first and run them on the unfixed code to see them fail (exploration). Then fix and rerun. Preservation tests are written against the unfixed behaviour and must pass before and after. Vitest for examples, fast-check for properties (`*.property.test.ts`). No network, no browser. Static CSS tests read the files with the helper in `styles/read-source.ts`.

### Exploratory Bug Condition Checking

**Goal**: show the failures on unfixed code and confirm the causes above.

**Test Plan**: the tests of the unit and property lists below, run before any change.

**Test Cases**:
1. **Live load**: `useLiveBundle(true)` under StrictMode reaches "ready" (fails: stays "loading").
2. **Fit**: `fitPadding(1120, true)` is not 48 (fails: no such function).
3. **Antimeridian**: `unwrapRing` on a Fiji-like ring (fails: no function; built RU/FJ have a jump).
4. **Sparkline**: `1,null,null,null,2,null,null,null,3` gives one move (fails: three).

**Expected Counterexamples**:
- Status change cancels the load; the constant padding ignores the overlay; rings copied as is.

### Fix Checking

**Goal**: for all inputs where C holds, the fixed code gives P.

**Pseudocode:**
```
FOR ALL X WHERE isBugCondition(X) DO
  result := fixed(X)
  ASSERT expectedBehavior(result)
END FOR
```

### Preservation Checking

**Goal**: for all inputs where C does not hold, the fixed code equals the original.

**Pseudocode:**
```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT original(X) = fixed(X)
END FOR
```

**Testing Approach**: property tests generate many inputs and catch edge cases that examples miss.

**Test Cases**:
1. **Validator**: null reference and ratio accepted; a grid zone without `demand` rejected.
2. **Ring**: rings with 0 or 1 jump unchanged; point counts equal.
3. **Replay**: a replay bundle keeps the replay legend and the opening line.
4. **Figure**: certainty and source still shown outside the two named places.
5. **Sources**: the two existing tests where `sources.json` never arrives still log.

### Unit Tests

Tests per task, with the file they go in:

- **Validator** (`packages/catalog-types`, existing test file, regression only): `reference: null` and `ratio: null` accepted; missing `demand` rejected.
- **useLiveBundle**: one fetch under StrictMode; one fetch after ten re-renders; none when `enabled` is false; reaches "ready"; failed load keeps its error.
- **fitPadding**: widths 390, 700, 1120 and 1440, each with and without overlay, plus a map under 640px tall; refit on resize only when padding changes.
- **Toolbar**: shows "Internet probes", "Air sensors", "Radio receivers"; no visible text "ripe-atlas"; `data-family` keeps the id; unknown id shown as is.
- **Overlay**: a simulation bundle shows `SIMULATION_LABEL` and not the opening line; a replay bundle shows the opening line; `data-kind` is set.
- **Static CSS** (`static-checks/`): no `pointer-events: none` under `.replay-overlay`; desktop theatre grid declares `height`; `.button` is not inline-flex; `base.css` controls inherit font; no file over 150 lines.
- **Router**: scroll to top on path change; kept when only the query changes (`router/Router.test.tsx`).
- **Headline**: one sentence with one certainty and one source and no full stop at the end; `RightPanel.test.tsx` expectation changed to the new text.
- **Sparkline**: `1,null,null,null,2,null,null,null,3` gives one move and two lines; `1,2,null x9,3` gives a second move.
- **Bins with no used witness**: no trace point, no "Figure withheld", `NO_FIGURES` shown.
- **/sources**: no log before the request ends; log after it ends with a missing line; the two existing tests pass.
- **Credit lines**: `ree` card has no "<" and ends "España."; registry test unchanged.
- **Accuracy**: event names shown (for example "Iberian Peninsula, 28 April 2025"), `data-event` keeps the id; delays "120 s after the onset" and "246 min before the onset"; "Not detected"; the rule 2.28 sentence is built from the committed headline, and the second sentence changes when the false-blackout figure is not 0.
- **Grid**: `NO_REFERENCE` text, no bar and no percentage, no 0; ordering lowest ratio first, null last; label "Latest demand".
- **Countries build** (`build/countries.test.ts`): built `countries.geo.json` has no jump over 180 for RU and FJ, and Antarctica is unchanged.

### Property-Based Tests

- **Validator `/grid`**: any grid zone with random null or numeric `reference` and `ratio` and a present `demand` is accepted; with `demand` removed it is rejected.
- **unwrapRing**: for any ring, point count is equal; a ring with 0 or 1 jump is unchanged; a ring with an even count of 2 or more has no remaining jump over 180.
- **fitPadding**: for any width and overlay flag the result matches the four cases of rule 2.7 and no side is under 48.
- **Sparkline gap rule**: for any series with nulls, the number of moves equals one plus the number of gaps over twice the smallest distance.
- **Figure value-only**: output has no certainty or source for any valid fact.

### Integration Tests

- `/history/iberia` fixture at 1440 and 390: toolbar, overlay link, rail rows and time bar are present in the order of rule 2.8.
- `/` with a zone selected: one fetch, loading text, then the sheet; scroll into view is called.
- `/devices` with a live bundle: live legend and zones ordered by lowest share.
- `/radio` with "The live reading" and DE typed: the evidence arrives.
- `/accuracy` with the committed `validation/scoreboard.json`: names, delays and the rule 2.28 sentence.
