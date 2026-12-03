# Bugfix Requirements Document

## Introduction

The control panel of spec 12 (`apps/web`) was opened in headless Chromium at 1440x900 and 390x844 with a real live reading (27 zones). Six groups of defects were reproduced. Two block use of the panel (a real reading is rejected, live evidence never arrives), two more break the replay page and the maps, and two make controls and figures unreadable. This spec fixes them without changing tokens, type scale or page structure. Task 1 rule 1 (nullable `reference` and `ratio` in the type and validator, `/grid` printing "none yet" and "no ratio") was done by `live-reading-fixes` and is kept.

Scope is `apps/web` plus `packages/catalog-types` only as far as Task 1 needs. Nothing changes in `scripts/`, engine, reader, Worker, `catalog/`, `validation/`, `fixtures/`, steering, tokens, fonts, page order, the size of `/live/state.json`, the witness registry, the overview map zoom, or Accuracy wording other than rules 7 and 8 of group F. No new dependency. Files stay at 150 lines or fewer. No browser is available to the implementer, so each rule is checked by a jsdom test or a static check.

## Bug Analysis

### Current Behavior (Defect)

**A. Real reading rejected (grid zone without reference)**

1.1 WHEN a grid zone carries `reference: null` and `ratio: null` (the reader writes them when the series is too short, as for grid.BA, grid.CH, grid.PT) THEN the validator in `packages/catalog-types` rejected the state at `grid.BA.reference` and the header said NOT LIVE. This is fixed by `live-reading-fixes` and stays fixed.

1.2 WHEN `/grid` shows a zone with no reference THEN it prints "none yet" and "no ratio" instead of one clear sentence, and cards are not ordered by ratio.

**B. Live evidence never arrives**

1.3 WHEN `useLiveBundle` sets its own status to "loading" THEN the effect, which lists `state.status` in its dependencies, reruns, its cleanup marks the load as cancelled, and the fetched file is discarded. This is seen on `/` (select a zone), on `/devices`, and on `/radio` with "The live reading" and DE typed.

1.4 WHEN a zone is selected on `/` THEN the sheet opens below the map and list without scrolling into view, and says nothing while the large file loads.

**C. Replay page out of shape**

1.5 WHEN `/history/iberia` is shown at 900px or wider THEN the theatre grid has a `min-height` and no `height`, so the sheet stretches the map; the overlay has no background and `pointer-events: none`, so its "Source" link cannot be used; and the toolbar, family counters, layer switches and rail rows have no rules.

1.6 WHEN `/history/iberia` is shown THEN `Map.tsx` fits the zones ignoring the overlay, so zones hide under it.

1.7 WHEN the theatre is shown under 900px THEN the overlay sits over the map and the layout has no defined order or map height.

1.8 WHEN the toolbar counters and layer switches are shown THEN they print the family id, and one id carries a third-party name ("RIPE-ATLAS-PROBES").

1.9 WHEN a simulation bundle is replayed THEN the overlay still opens with "A past event, replayed minute by minute.", and the 36px simulation label pushes the time bar out of the window.

**D. Bands across maps**

1.10 WHEN a country polygon crosses the antimeridian (Fiji polygon 1, Russia polygons 9 and 10) THEN `build/countries.ts` copies its geometry as is and the map draws a band across the world.

1.11 WHEN `/devices` shows its live map THEN `Map.tsx` shows the replay legend, and the zones are not ordered by reporting share.

**E. Controls and navigation**

1.12 WHEN a `.button` holds text and a span written by `Words` THEN the label reads "REPLAY A REALBLACKOUT" and "NEXT:BLACKOUTHISTORY", because `chip.css` makes `.button` inline-flex and drops the space; and form controls do not inherit the page font.

1.13 WHEN the hero is shown THEN its veils, image credit and headline wrap are wrong (`hero.css` lines 27 and 65), and the `.counters` columns (`card.css` line 10, minimum 180px) do not give 2x2 at 390 and six in a row at 1440.

1.14 WHEN the user navigates to another path THEN `Router.tsx` keeps the old scroll position.

1.15 WHEN the hindsight switch is shown THEN it has no style class and no pressed look.

**F. Dump-like figures and grid cards**

1.16 WHEN the headline sentence and the replay overlay show figures THEN each figure repeats its certainty and source, so the sentence is unreadable.

1.17 WHEN a bin has no used witness THEN the fused trace turns it into a point at 0 and the engine section shows two figures for it.

1.18 WHEN a sparkline series has a null THEN the pen lifts at every null.

1.19 WHEN `/grid` shows a card THEN the label, the foot and the ratio bar colour are unclear, and the bar can use `--confirmed`.

1.20 WHEN `/sources` is shown before `sources.json` arrives THEN it logs a missing credit line for every source.

1.21 WHEN a credit line contains a placeholder such as "Last updated <date>" (the `ree` line) THEN the card shows the angle brackets.

1.22 WHEN the Accuracy events table is shown THEN rows show the event id, delays carry a sign, and an undetected event has no clear wording.

1.23 WHEN the Accuracy page shows the counter of alarms wrongly called a blackout THEN no sentence says what that figure means.

### Expected Behavior (Correct)

**A. Grid zone without reference**

2.1 WHEN a grid zone carries `reference: null` and `ratio: null` THEN the validator SHALL CONTINUE TO accept the state, and SHALL still reject a grid zone with no `demand`. (Keep; do not redo.)

2.2 WHEN `/grid` shows a zone with no reference THEN it SHALL show the exported constant `NO_REFERENCE` = "No reference yet: not enough history to compare with.", no ratio bar and no percentage, and SHALL never show 0. "none yet" and "no ratio" give way to this text. Cards SHALL be ordered by lowest ratio first, and a card with no ratio goes last.

**B. Live evidence arrives**

2.3 WHEN `useLiveBundle` is mounted with `enabled` true THEN it SHALL start one load per mount, with `enabled` and `fetchImpl` as the only effect dependencies, so a change of its own status never starts or cancels a load. WHEN `enabled` is false THEN it SHALL NOT call fetch.

2.4 WHEN a zone is selected on `/` THEN the sheet SHALL scroll into view (wrapper class `live-sheet`, `scroll-margin` 80px). WHILE the file loads the sheet SHALL show, above the skeleton and with `role="status"`, the exported constant `LOADING_EVIDENCE` = "Loading the evidence: the last eight hours of every witness. It is a large file."

**C. Replay page in shape**

2.5 WHEN the window is 900px wide or more THEN the theatre grid SHALL have height `100vh - 64px` (minimum 560px) and 24px margin below, with rows toolbar (auto), rail+map+sheet (rest, min 0), cinema readout (auto), time bar (auto). Rail and sheet SHALL scroll inside their cells and the sheet SHALL NOT stretch the map.

2.6 WHEN the overlay is shown THEN it SHALL be a solid block 440px wide and never wider than the map less 32px, padding 12px 16px, background `--night`, border 1px `--hairline`, taking pointer events so its "Source" opens.

2.7 WHEN the map is fitted THEN `map/view.ts` SHALL export `OVERLAY_WIDTH_PX` 440, `OVERLAY_HEIGHT_PX` 320 and `fitPadding(mapWidth, overlay)`: no overlay or width under 640 gives 48px on every side; from 960 gives 488 left and 48 on the others; between gives 368 top and 48 on the others; a map under 640px tall gives 48 on every side. The fit SHALL move out of `Map.tsx` into `view.ts` and SHALL be redone on resize only when the padding changes.

2.8 WHEN the window is under 900px THEN the grid SHALL have no fixed height, with order overlay, map, rail, time bar, sheet; the map SHALL be 45vh tall (minimum 320px) and the overlay SHALL be in the flow, not over the map.

2.9 WHEN the toolbar is shown THEN it SHALL be one wrapping row (gap 8px 24px, padding 8px 16px, background `--panel`, `--hairline` line below, label size, `--ink-soft`), family names in display face, upper case, letter-spacing 0.14em, `--signal`, values `--ink`, and counters SHALL use sources mode "on-demand".

2.10 WHEN family names are shown THEN the toolbar and layer switches SHALL show "Internet probes", "Air sensors" and "Radio receivers" (names in `src/copy/`), an unknown id SHALL be shown as is, and `data-family` SHALL keep the id. (Droppable first if the session is cut.)

2.11 WHEN layer switches and the play button are shown THEN they SHALL carry classes `chip layer-switch` and `button timebar-play`.

2.12 WHEN a rail row is shown THEN it SHALL be a 2-column grid: zone name (display face, upper case, zone size, `--ink`) and level word on the right (display face, upper case, 0.14em, `--light`; `--confirmed` when confirmed; `--ink-soft` when hatched), padding 12px 16px, `--hairline` line below, 2px left border `--light` when pressed. The source and time of the figure and the words of the small trace SHALL stay in the document for screen readers, visually hidden.

2.13 WHEN a simulation bundle is replayed THEN the overlay SHALL show `SIMULATION_LABEL` ("Simulation. Not a real event.") in place of "A past event, replayed minute by minute."; the theatre section SHALL carry `data-kind` with the bundle kind; the simulation label SHALL have a fixed height of 36px border included; and from 900px the grid of a simulation SHALL be `100vh - 100px` tall so the time bar stays in the window. A replay SHALL keep the opening line.

2.14 WHEN new theatre rules are added THEN they SHALL go in the new file `theatre/theatre-parts.css` so no file passes 150 lines.

**D. No bands, right legend**

2.15 WHEN `build/countries.ts` copies a ring THEN `unwrapRing` SHALL add 360 to each negative longitude of a ring with an even number (2 or more) of jumps over 180deg of longitude between consecutive points, and SHALL leave a ring with no jump or one jump (it goes round a pole) untouched.

2.16 WHEN a map has no bundle, or a bundle of kind "live" THEN its legend SHALL be `LIVE_LEGEND_LINE`. WHEN `/devices` lists zones THEN they SHALL be ordered by lowest reporting share first.

**E. Controls and navigation**

2.17 WHEN a `.button` is shown THEN it SHALL be inline-block with min-height 44px, min-width 44px, padding 11px 24px, line-height 20px, centred text, and SHALL NOT stretch in a column; `button, input, select, textarea` SHALL inherit the font.

2.18 WHEN the hero is shown under 900px THEN it SHALL have a top veil from `--night` to transparent over 128px and a bottom veil solid `--night` up to 40% and transparent at 85%; from 900px the same top veil over the existing left veil; the image credit SHALL have `--night` background and padding 2px 8px; the headline SHALL use `text-wrap: balance`. `.counters` columns SHALL have a minimum of 150px (2x2 at 390, six in one row at 1440).

2.19 WHEN `navigate` changes the path THEN it SHALL set scroll to top; WHEN only the query changes THEN it SHALL keep scroll.

2.20 WHEN the hindsight switch is shown THEN it SHALL carry classes `chip hindsight-switch`, and a `button.chip` with `aria-checked="true"` SHALL look pressed.

**F. Readable figures and cards**

2.21 WHEN `Figure` is given sources mode "value-only" THEN it SHALL print the value and nothing else. In `HeadlineSentence` the first four figures SHALL use it and the last SHALL keep certainty and source. For the Iberia fixture the text SHALL read "Power outage. Confirmed. Probability 0.98. Dark share 0.89 (low to high). 3 independent blocks", with the two interval bounds to two decimals, then certainty and "Source", and no full stop after the last figure. In the replay overlay "Probability" SHALL use "value-only" and "Dark share" SHALL keep certainty and source.

2.22 WHEN a bin has no result or no used witness THEN it SHALL NOT be a point of the fused trace, and the engine section SHALL show the exported constant `NO_FIGURES` = "No figures here: no witness is used at this time." in place of its two figures.

2.23 WHEN a sparkline series has nulls THEN it SHALL join consecutive published values and lift the pen only where the distance between two values is more than twice the smallest distance found in the series.

2.24 WHEN `/grid` shows a card THEN the label SHALL be "Latest demand", the foot SHALL say "As of HH:MM UTC" and the source ids, and the ratio bar SHALL NOT use `--confirmed`.

2.25 WHEN `/sources` is shown THEN it SHALL log a missing credit line only after the request for `sources.json` has ended.

2.26 WHEN a credit line is shown THEN it SHALL NOT show a placeholder between angle brackets. The `ree` card SHALL show its line cut before "Last updated <date>": "Source: Red Eléctrica de España." The registry and its test do not change.

2.27 WHEN the Accuracy events table is shown THEN each row SHALL show the `name` of the event from the catalogue index (for example "Iberian Peninsula, 28 April 2025"), not its id, and keep the id in `data-event`. A delay SHALL be written without sign: "120 s after the onset" or "246 min before the onset" (minutes from 600 s up, rounded). An undetected event SHALL say "Not detected".

2.28 WHEN the Accuracy page shows the counter of alarms wrongly called a blackout THEN beside it one sentence built only from `headline` of `validation/scoreboard.json` SHALL read "On ordinary days it raised <watch> watches and <confirmed> confirmed alarms in <zone-hours> zone-hours. None of them was called a power blackout." WHEN the false-blackout figure is not 0 THEN the second sentence SHALL give that figure instead. No figure is typed by hand.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a grid zone has a reference and a ratio THEN the system SHALL CONTINUE TO show its ratio bar and percentage, and the validator SHALL CONTINUE TO reject a state whose grid zone has no `demand`.

3.2 WHEN `enabled` is false, or a load has already finished for the mount THEN the system SHALL CONTINUE TO make no extra fetch, and a failed load SHALL CONTINUE TO report its error as before.

3.3 WHEN the window is under 640px wide or the map has no overlay THEN the system SHALL CONTINUE TO fit zones with 48px padding on every side.

3.4 WHEN a ring has no antimeridian jump, or one jump around a pole (Antarctica), THEN the system SHALL CONTINUE TO copy it unchanged, and point counts SHALL stay equal.

3.5 WHEN a replay bundle is of kind "replay" THEN the system SHALL CONTINUE TO show the replay legend and the opening line "A past event, replayed minute by minute."

3.6 WHEN the engine, reader, Worker, `scripts/`, `catalog/`, `validation/`, `fixtures/`, steering, tokens, fonts, page order, the overview map zoom, or the witness registry are used THEN the system SHALL CONTINUE TO behave and read as before.

3.7 WHEN the two existing `/sources` tests expect a log because `sources.json` never arrives THEN the system SHALL CONTINUE TO pass them.

3.8 WHEN a figure outside the headline sentence and the replay overlay is shown THEN the system SHALL CONTINUE TO render its certainty label and source next to it, as `data-truth.md` requires.

3.9 WHEN the Accuracy page shows text other than the events table and the sentence of rule 2.28 THEN the system SHALL CONTINUE TO show it as before.

3.10 WHEN a bin has a used witness THEN the fused trace SHALL CONTINUE TO draw its point, and the engine section SHALL CONTINUE TO show its two figures.
