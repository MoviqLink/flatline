# Implementation Plan: Control panel

## Overview

Fourteen steps in one line: look and build rules first, then the pure live view, the frame, the map, the pages in navigation order, the cross-page tests, and one final check. During tasks run only the web tests (`npm test -w @flatline/web`, single run). The full check and the web build run once in task 14. Write only in `apps/web`, `apps/radio` (task 11), `.kiro/steering/design.md` and this spec folder. Do not commit. Every source and CSS file stays at or under 150 lines.

## Tasks

- [x] 1. Tokens, type, base CSS and steering
  - [x] 1.1 Update `styles/tokens.css`, `tokens.ts`, `pairs.ts` and `.kiro/steering/design.md` with the new tokens, scale and graphic language; split CSS into `type.css`, `frame.css`, `hero.css`, `card.css`, `chip.css`, `button.css`, `motion.css`
    - Import Barlow Condensed 500 and 600 in `styles/fonts.ts`
    - Change existing tests only where pinned to the old colour or size
    - _Requirements: 3.1, 3.3, 3.5, 3.6, 3.7, 3.8_
  - [x] 1.2 Extend `TEXT_PAIRS` and write the contrast test for ink, ink-soft, light, confirmed, watch and signal on night and panel
    - **Property 11: Contrast**
    - **Validates: Requirements 3.2**

- [x] 2. Build rules, index.html and worker config
  - [x] 2.1 Add `@fontsource/barlow-condensed` to the dependency allow-list, the hero images and `maplibre-gl-worker-` prefix to built-site rules and `sizes.ts` (lazy), and the new paths to `spa-fallback.ts`
    - _Requirements: 15.1, 15.4_
  - [x] 2.2 Set `worker: { format: "es" }` in `vite.config.ts` and rewrite `index.html`: description, Open Graph with hero image, theme-color #070A10, `lang="en"`, SVG favicon, two media-query preload links for the hero image
    - _Requirements: 14.1, 15.2_

- [x] 3. Live view, glossary and page copy
  - [x] 3.1 Write `live/live-state.ts`, `live-words.ts` and `LiveContext.tsx` (loads `loadApiState`, refresh every 60 s with chained `setTimeout`, time passed in)
    - Pill, age text, hero label, hero sentence, counters, stale greying
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_
  - [x] 3.2 Write `copy/glossary.ts`, `Glossary.tsx` and `copy/pages.ts` (titles, descriptions, opening sentences, next steps)
    - _Requirements: 4.1, 4.5, 4.7_
  - [x] 3.3 Tests for each live state, including two and four zones above normal; stale never current; no_reading never normal
    - **Property 1: Stale view**
    - **Property 2: Sentence length**
    - **Property 3: Absent reading**
    - **Property 4: No reading is not normal**
    - **Validates: Requirements 1.2, 1.3, 1.4, 1.5, 1.7**

- [x] 4. UI primitives
  - [x] 4.1 Write `ui/` components: Section, Counter (`data-figure`), Chip, Card, ShowAll, Skeleton, Notice, Sparkline, with `formatRate` (max two decimals)
    - _Requirements: 3.4, 3.5, 4.2, 4.3, 4.4, 4.6, 2.11_
  - [x] 4.2 Property tests for `ShowAll` and `formatRate`
    - **Property 9: Rate rounding**
    - **Property 10: Show all**
    - **Validates: Requirements 4.3, 4.6, 10.5**

- [x] 5. Frame, menu and router
  - [x] 5.1 Write `shell/TopBar`, `Menu`, `Footer`, `NextStep`, `Frame` and `usePageMeta` from one `NAV` list; update the router with `/grid`, `/devices`, `/history`, `/history/<id>`, `/radio`, `/agents` and the redirects from `/replay`
    - Replace the old `NavBar`; update `NavBar.test.tsx` and `App.test.tsx` only where pinned to old navigation
    - Not-found page in the new frame
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10_
  - [x] 5.2 Tests: menu opens, closes with Escape, traps focus, sets `aria-expanded`, marks the current page; pill and age for each live state; `/replay/<id>` leads to `/history/<id>`
    - **Property 13: Old addresses**
    - **Validates: Requirements 2.4, 2.5, 2.6, 2.7, 2.9**

- [x] 6. Map defects
  - [x] 6.1 In `map/map-types.ts` load maplibre and the worker URL before creating the map; add the hatch image before layers and on `styleimagemissing`; keep the fake map in step
    - _Requirements: 14.1, 14.2, 14.6_
  - [x] 6.2 Add `map/land.ts` (all countries as land under zones, legend line), `map/view.ts` (fit with padding and zoom cap) and `map/labels.ts` (collision by level rank on `moveend`)
    - _Requirements: 14.3, 14.4, 14.5_
  - [x] 6.3 Property test for label collision and tests for the fake map calls
    - **Property 6: Label collision**
    - **Validates: Requirements 14.5**

- [x] 7. Zone sheet and Overview
  - [x] 7.1 Write `sheet/` (Answer, Evidence, Power or network, Sources; live bundle loaded on open; missing witnesses in words)
    - _Requirements: 5.5, 5.6, 4.8, 1.7_
  - [x] 7.2 Write `pages/overview/`: hero with image credit, counters, map with zone list, "Sources right now", "Proven on real blackouts", next step; fix the 1440 layout and keep credit lines out of the top area
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.7, 5.8, 14.7, 1.3_
  - [x] 7.3 Tests for hero and counters in each live state; seven-figure budget on Overview
    - _Requirements: 4.2, 5.1, 5.3_

- [x] 8. Power grid and Connected devices pages
  - [x] 8.1 Write `pages/grid/`: cards by shortfall, eight-hour line with dashed reference, closed "Zones with no operator feed (N)", next step
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  - [x] 8.2 Write `pages/devices/`: family counters, beacon map with halo (existing minimum count kept), per-zone bars, next step
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
  - [x] 8.3 Tests for both pages in each live state
    - _Requirements: 6.4, 7.5_

- [x] 9. Blackout history and Replay pages
  - [x] 9.1 Write `pages/history/` with filter chips and cards, simulation card
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [x] 9.2 Write `replayStart` and the replay page: level word, time bar by level, onset label, "Warming up" text, "Missing witnesses", cinema mode kept, next step to Accuracy; update `Theatre` tests only where pinned to old colour or size
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6_
  - [x] 9.3 Property test for the replay start bin
    - **Property 5: Replay start**
    - **Validates: Requirements 9.1, 9.2**

- [x] 10. Accuracy page
  - [x] 10.1 Write `pages/accuracy/`: verdict block, six counters, events table with stacked rows on phone, closed "How this was computed", sources on demand, rounding to two decimals; remove the per-figure credit lines
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 4.4, 4.6_

- [x] 11. Radio and mesh page
  - [x] 11.1 In `apps/radio` add `src/query-reply.ts` (pure, no `node:` import, `TextEncoder` for byte length), use it from `gateway.ts`, and add the `./desk` export; add `@flatline/radio` to the web dependencies
    - Gateway behaviour and its tests stay as they are; they run in task 14
    - _Requirements: 11.8, 15.5_
  - [x] 11.2 Write `pages/radio/`: opening line, sentence, Radio_Desk (reply line in mono, bytes against limit, field-by-field decoding, gateway error line, live or replay source with `.REC` or `.SIM`), SVG drawing, two links, next step to For agents
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.9_
  - [x] 11.3 Property tests: desk bytes equal gateway bytes for any valid query; invalid query gives the gateway error line
    - **Property 7: Radio desk bytes**
    - **Property 8: Radio desk error**
    - **Validates: Requirements 11.6, 11.7**

- [x] 12. For agents and Method and sources pages
  - [x] 12.1 Write `pages/agents/`: JSON block with "Show one zone" (30 lines at most), line pattern and live example, MCP table and copyable configuration, relative addresses only
    - _Requirements: 12.1, 12.2, 12.3, 12.4_
  - [x] 12.2 Write `pages/method/`: four blocks with stroke drawings in signal, one card per source with "Stored here" or "Not stored here"; next step to Radio and mesh
    - _Requirements: 13.1, 13.2_

- [x] 13. Cross-page tests and static checks
  - [x] 13.1 Test each page for one h1, its opening sentence and its closing button; no view above seven `[data-figure]` outside closed details; a list of twenty rows shows eight and the control
    - **Property 12: Page structure**
    - **Validates: Requirements 4.1, 4.2, 4.7**
  - [x] 13.2 Extend the static checks: no `infinite`, no foreign origin in source or built files, file length of 150 lines for new source and CSS, credit lines only in Sources blocks
    - **Property 14: Same origin**
    - **Validates: Requirements 15.4, 3.7, 3.8**

- [x] 14. Final check and report
  - [x] 14.1 Run once: web tests, `apps/radio` tests, typecheck, full `npm test`, and `npm run build -w @flatline/web`; fix failures
    - _Requirements: 15.1, 15.6, 11.8_
  - [x] 14.2 Write the final report: what each page shows in each live state, what could not be verified without a browser, built CSS and JS size, what passed, decisions made alone and points of the brief thought wrong
    - Include the change in `apps/radio` and the seven-figure decision on Overview
    - _Requirements: 15.5_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1", "2.2"] },
    { "id": 1, "tasks": ["1.2", "3.1", "3.2", "4.1", "6.1", "11.1"] },
    { "id": 2, "tasks": ["3.3", "4.2", "5.1", "6.2", "11.2"] },
    { "id": 3, "tasks": ["5.2", "6.3", "7.1", "11.3", "12.1", "12.2"] },
    { "id": 4, "tasks": ["7.2", "8.1", "8.2", "9.1", "10.1"] },
    { "id": 5, "tasks": ["7.3", "8.3", "9.2"] },
    { "id": 6, "tasks": ["9.3", "13.1", "13.2"] },
    { "id": 7, "tasks": ["14.1"] },
    { "id": 8, "tasks": ["14.2"] }
  ]
}
```

## Notes

- Tasks run one wave at a time. Within a wave they touch different files.
- Only web tests run during tasks. Task 14.1 runs everything once.
- A property test keeps the number and name of its property in `design.md`.
- Pages and sheets read live data through `LiveContext` and never call a loader's internals. Loader contracts do not change.
