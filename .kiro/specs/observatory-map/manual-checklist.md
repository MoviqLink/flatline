# Manual checklist: observatory map

These checks need a real browser. No static check covers them. Run them before a release and write the outcome in the Result column (pass, fail with a note, or n/a with the reason). The Result column starts empty.

## Open the site locally

Production build (the checks below use this build unless a row says otherwise):

1. `npm run build -w @flatline/web`. It writes the site to `apps/web/dist/site`.
2. Serve that folder with any static server, for example `python3 -m http.server 8080 -d apps/web/dist/site`, or `npx vite preview --outDir dist/site` from `apps/web`.
3. Open `http://localhost:8080/`. A path such as `/replay/<id>` needs the server to fall back to `index.html`. With the plain Python server, start from `/` and use the in-page links.

Development server: `npm run dev -w @flatline/web` (it builds the country shapes, then runs `vite`). Open the address it prints, normally `http://localhost:5173/`.

Replay rows need a built catalogue. When `catalog/index.json` is absent the catalogue page shows "No replay has been built yet", and the Theatre rows below cannot run. Build the catalogue first, or mark those rows n/a with that reason. Test bundles are excluded from the production build (Requirement 22.9).

Viewports: use the browser's responsive mode for 1440 x 900 (desktop) and 390 x 844 (phone, touch emulation on where a row says touch). Chrome DevTools is enough.

## Checks

| # | Check | Viewport | Steps | Expected result | Requirements | Result |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | No sideways scroll on every page | 390 and 1440 | Open `/`, `/replay`, a replay, `/scoreboard`, `/sources`, and a missing path such as `/nope`. Try to scroll sideways and compare `document.documentElement.scrollWidth` with `clientWidth` in the console. | No page scrolls sideways at either width. `scrollWidth` equals `clientWidth`. | 20.3 | |
| 2 | Hit targets on touch | 390 with touch emulation | On each page, inspect every link, button, slider, Rail row and the Play toggle. Read the box size in the element inspector. | Every interactive element is at least 44 px high and wide. | 20.8 | |
| 3 | Home page visible without scrolling, desktop | 1440 | Open `/` with the page scrolled to the top. | The map, the text "Live feed not connected in this build" with its reason sentence, and the link "Replay a recorded event" are all visible with no scrolling. | 3.1, 3.2, 3.5 | |
| 4 | Home page visible without scrolling, phone | 390 | Open `/` with the page scrolled to the top. | The map, the same text and the replay link are all visible with no scrolling. | 3.1, 3.2, 3.5 | |
| 5 | Home page shows no live state | 1440 | Open `/`. | Every country is bare land. There is no "All quiet" text, no Level, no probability and no counter. | 3.3, 3.4 | |
| 6 | Text contrast as drawn | 1440 | In a replay with a zone selected, check the Rail rows, the panel text, the Time_Bar text and the Simulation_Label with the DevTools contrast tool or a colour picker on the screen. | Each text sample has at least 4.5:1 against the pixels behind it. | 20.13, 20.6, 16.4 | |
| 7 | Text contrast as drawn, phone | 390 | Repeat check 6 in the bottom sheet and the Time_Bar. | Each text sample has at least 4.5:1 against the pixels behind it. | 20.13, 20.6 | |
| 8 | Desktop layout | 1440 | Open a replay and select a zone. | Map fills the window. Rail is 320 px wide on the left. The panel is 420 px wide on the right. The Time_Bar is at the bottom. | 20.1 | |
| 9 | Phone layout and order | 390 | Open the same replay and select a zone. | Map on top, bottom sheet below with the Rail and the panel content in the same order as on desktop. | 20.2 | |
| 10 | Globe on wide screens | 900 and 1440 | Open `/` and a replay. Resize to exactly 900 px wide, then to 1440. | The map is drawn as a globe at 900 px and wider. | 6.5 | |
| 11 | Flat map on narrow screens | 899 and 390 | Resize to 899 px, then to 390. | The map is drawn flat, not as a globe. | 6.6 | |
| 12 | Hatch on a Hatched_Zone only | 1440 | Open a replay that has a zone with no witnesses. Step through bins. Look at every zone state. | The hatch shows on the Hatched_Zone, with no fill and a hairline outline. It shows on no zone that is none, watch or confirmed, and nowhere else on the page. | 7.8, 7.9 | |
| 13 | Level readable without colour | 1440 | Take a screenshot of a replay with a watch zone and a confirmed zone and view it in greyscale. | Watch is a dashed outline and the word. Confirmed is a solid outline, no fill and the word. Hatched is a pattern and the words "No data" or "No witnesses here". | 7.6, 7.7, 7.11, 20.11 | |
| 14 | Legend line | 1440 | Open a replay. | The line "Zones with no outline are not in this replay" is visible near the map. | 7.10 | |
| 15 | Keyboard path through the page | 1440 | From the top of a replay, press Tab repeatedly, then Shift+Tab back. | Focus passes through the navigation, the Rail rows, the panel controls and the Time_Bar in a sensible order. Every focused element has a visible outline. Nothing traps focus. | 20.7 | |
| 16 | Keyboard in the Rail | 1440 | Focus the Rail. Press the arrow keys, then Enter on a row. | Arrows move focus between rows. Enter selects the zone, the panel opens and the map shows the same zone selected. | 9.9, 7.12 | |
| 17 | Keyboard in the Time_Bar | 1440 | Focus the scrubber. Press Left, Right, Home and End. | Left and Right move one bin. Home goes to the first bin and End to the last. The time text and the Rail order update. | 10.12, 10.13 | |
| 18 | Play never starts alone | 1440 and 390 | Open a replay and wait 30 seconds without touching anything. Change zone and bin by hand. | The Time_Bar does not move. Play stays off. | 10.10, 21.5 | |
| 19 | Play stops at the end and does not loop | 1440 | Press Play and wait. Then press Play again at the last bin. | Play advances one bin per step, stops at the last bin and turns off. Pressing Play at the last bin stays there. | 10.7, 10.8, 10.9, 10.11 | |
| 20 | Reduced motion | 1440 | Turn on the system or DevTools "prefers-reduced-motion: reduce" setting. Change bins and select zones. | No state change animates. In the Elements panel no element has an active transition. | 21.3 | |
| 21 | Motion without the preference | 1440 | With the preference off, change the bin. | One transition of at most 200 ms. Nothing pulses, loops or spins. | 21.1, 21.2, 21.4 | |
| 22 | Cinema view hides the side panels | 1440 | Open a replay with `?cinema=1` appended. | The Rail and the panel are hidden. The map and the Time_Bar remain. The page has no link to the cinema view. | 17.1, 17.2, 17.6 | |
| 23 | Cinema keeps state and keys | 1440 | In a replay, select a zone and a bin, add `?cinema=1`, then use Left, Right and Home on the scrubber. | The zone, bin and playback are unchanged by the switch. The Time_Bar keys still work. | 17.3, 17.4 | |
| 24 | Escape leaves cinema | 1440 | In the cinema view press Escape. | `?cinema=1` is removed from the address and the Rail and panel come back. | 17.7 | |
| 25 | Other query parameters do nothing | 1440 | Add `?assemble=1` and `?cinema=0` to a replay. | The view does not change. | 17.5 | |
| 26 | Simulation label on every screen | 1440 and 390 | Open a simulation replay. Check the catalogue row, the Theatre with and without a selected zone, with `?cinema=1`, and at 390. | "Simulation. Not a real event." shows on every one of those screens, at 13 px or larger. No control hides it. | 16.1, 16.2, 16.3, 16.4, 16.5 | |
| 27 | Map failure leaves the rest working | 1440 | In DevTools block the Map chunk request (or disable WebGL), then reload a replay. | The text "Map unavailable in this browser" shows. The Rail, the panel and the Time_Bar still work. | 6.10, 9.8 | |
| 28 | Rail does not wait for the Map | 1440 | Throttle the network to slow 3G and reload a replay. | The Rail and the text render before the Map chunk arrives. | 6.9, 9.8 | |
| 29 | No request to another origin | 1440 | Open the Network panel, reload `/`, a replay, `/scoreboard` and `/sources`. Sort by domain. Check for fonts, tiles, sprites and glyphs. | Every request goes to the local origin. No font service, tile server or analytics request appears. No cookie is set. | 6.2, 22.1, 22.2, 22.4 | |
| 30 | Natural Earth credit | 1440 and 390 | Open `/` and a replay. | "Made with Natural Earth" shows on each page that shows the map. | 6.11 | |
