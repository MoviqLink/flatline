---
inclusion: auto
name: design
description: Art direction of the interface: colour, type, layout, motion, words and accessibility. Use when writing or changing anything a person sees: the web app, the light page, the sentinel page, charts and copy.
---

# Design

## The idea

A map of the world at night, where the light is the data. A zone glows while its witnesses are reporting. When they fall silent, it goes dark. A blackout is a hole in the light, which is what it is.

The name gives the second motif: the trace. Each witness is a thin line over time. During an outage the lines drop and run flat. The fused estimate is the one line drawn over them.

Nothing else is decoration. This is an instrument, and people may open it during an emergency.

## Colour

| Token | Value | Use |
| --- | --- | --- |
| `--night` | `#111317` | Page and map background |
| `--panel` | `#1A1D23` | Panels and sheets |
| `--hairline` | `#34373D` | Borders, axes, grid lines |
| `--ink` | `#F2F1EF` | Text |
| `--ink-soft` | `#AEB2B9` | Secondary text, units |
| `--card` | `#21262C` | Data cards |
| `--track` | `#2A2E34` | Unfilled chart tracks |
| `--stable` | `#7FD1A0` | Fresh reading, every watched zone normal |
| `--nuclear` | `#BEA3F4` | Generation legend: nuclear |
| `--gas` | `#E68F75` | Generation legend: gas |
| `--coal` | `#B4A496` | Generation legend: coal |
| `--hydro` | `#80BBF1` | Generation legend: hydro |
| `--wind` | `#69CFCA` | Generation legend: wind |
| `--solar` | `#F4C95C` | Generation legend: solar |
| `--biomass` | `#A2CA7F` | Generation legend: biomass |
| `--other` | `#A8B3C4` | Generation legend: other |
| `--light` | `#FFB05C` | Lit zones, normal traces, display titles |
| `--watch` | `#FFB05C` | "Watch" outline, dashed |
| `--confirmed` | `#FF5C3C` | "Confirmed" outline, solid, and the fused trace while the level is confirmed |
| `--stale` | `#5B6475` | A covered zone with no usable witness now, always with a hatch pattern |
| `--signal` | `#7EB0C4` | Labels, axes and secondary marks (cool blue) |
| `--land` | `#0E141E` | Land that is not covered: no name, no state |

- A lit zone is filled with `--light` at an opacity that follows its reporting share. A dark zone has no fill.
- A covered zone (one the replay or the feed has data for) always has a hairline outline and its name. Its fill is `--light` at an opacity of 0.15 + 0.85 x lit share while the level is none or watch, and it has no fill while the level is confirmed: the hole in the light. Land that is not covered is drawn in `--land` with hairline borders, no name and no state, and one legend line says so.
- Historical replays may overlay the catalogue’s aggregated probe cells. Colour represents contact relative to each cell’s replay peak. Country fills and outlines retain their Flatline estimate meaning. A nearby link on the devices page shows geographic proximity between aggregate cells.
- State is never carried by colour alone. Watch is a dashed outline plus the word. Confirmed is a solid outline plus the word. Stale is hatched plus the word. `--light` and `--watch` are the same amber, and `--confirmed` is a close warm red, so the word and the outline style always carry the state.
- Text contrast is at least 4.5:1. No glow effects, no glass. The only gradient is the dark fade over the hero image (`hero.css`). The only blur is the soft halo of beacon cells on the map.

## Type

- Display: Barlow Condensed 500 and 600, in capitals, letter-spacing 0.14em for labels and 0.04em for large words and figures. Text: IBM Plex Sans. Numbers, times and codes: IBM Plex Mono, tabular. Self-hosted through `@fontsource`. No request to a font service.
- A figure never appears without its unit, its source and its certainty label (see `data-truth.md`).
- Scale: 14 label, 18 body, 22 zone name, 36 counter figure, 56 page title, 72 hero sentence (40 on a phone), 96 the level word of a replay (56 on a phone).

## Graphic language of the film

- Section header: a display title in `--light`, one line in `--ink-soft`, a hairline under both.
- Counter: a 2 px `--light` bar at the left, the label in display capitals in `--signal`, the figure in display numerals in `--light`, its unit and certainty small beside it.
- Chip: outlined, display capitals, 24 px high. Button: outlined in `--light`, display capitals, 44 px high. The main one of a page is filled `--light` with `--night` text.
- Give each card one subject, a ruled heading, a short interpretation and space around the chart. Use `--card`, a 1 px hairline and an 8 px radius. Links keep a visible hover and focus state.
- Show a percentage inside its ring, values beside thick rounded bars and generation shares in a single stacked bar with a named legend. Time charts have readable units and a time scale. Long chart lists can be paged with the keyboard.
- A chart can share one footer for values with the same source, observation time and certainty. Identify calculated results separately.
- Spacing: 24 px between blocks on a phone, 56 px on a desktop. Outside a map, content is at most 1200 px wide.
- Top bar: 64 px, fixed, menu button, wordmark FLATLINE, reading status and time, and an EN/ES selector. Replays use their own historical or simulation label. A 1 px `--light` line under it is the flat line.
- Menu: put the live incident check, country electricity and device coverage first, with the low-bandwidth text link beside them. Group past events and technical tools below. Use short destination names with a single pictogram, without subtitles.
- On a country page, use one continuous reading order. Electricity cards share a width and a short centered vertical rule that links demand to generation. Generation shares refer to the published generation total.
- Motion: a section fades and rises 12 px once, in 400 ms, on first view. The hero image settles from 1.04 to 1 once, in 1.2 s. Nothing loops. Transitions only, no keyframes.

## Layout

Desktop, 1440 wide:

- The map fills the window.
- Left rail, 320 px: zones ordered by level, then by probability. Each row has the zone name, the level in words, the probability and a small trace of the last six hours. The probability of an outage has no interval; the interval belongs to the dark share.
- Right panel, 420 px, when a zone is selected: headline, the fused trace, then one small chart per witness on a shared time axis, then attribution ("power" or "network", with the two figures behind it), then sources with credit lines.
- Bottom bar: time. Live by default. In a replay it is a scrubber with the onset marked.

Phone, 390 wide: map on top, a bottom sheet with the same content in the same order. Nothing scrolls sideways.

The calm state is the normal state and must look finished: "Grid stable" with a green dot for a fresh reading where all watched zones are normal, the time of the last check, and the catalogue of replays one tap away.

## Motion

- Nothing loops. No pulsing, no spinners that run for more than a moment, no animated backgrounds.
- A change of state transitions once, in 200 ms or less.
- A replay starts only when the user presses play, advances one bin per step at a stated rate, and stops at the end. It never starts by itself.
- While a replay plays, the thumb of the time bar crosses one step in the time the step lasts, at a constant speed, so that it does not jump. It is the one transition that may last longer than 200 ms after a change of state.
- `prefers-reduced-motion` removes every transition.

- A country has two continuous sections, the power grid and the Flatline node network. Demand and generation each carry their own time, scope and units.
- Use only counts assigned to the selected country. Geographic edges join nearest neighbours. Show a station and an aggregate cell with different shapes. Green denotes a report at the displayed time. Red denotes an observed loss of contact against a comparable interval. Grey denotes unknown status or inventory. Local power failure requires electrical corroboration in the same area and interval.

## Words

- Plain and exact. "Power outage confirmed. Probability 0.93. Dark share 0.15 (0.11 to 0.19). Three independent blocks." No exclamation marks, no drama, no jokes inside the instrument.
- Say what is not known. "No witnesses here" is an answer.
- Sentence case everywhere. Times in UTC with the local time of the zone beside it.
- English is the default language. Remember the choice and translate visible text, accessible labels, map names, and page titles. Use the language's separators for figures and preserve source credits. The text version and API use their original English.

## The light page

`/lite` is for a phone on a weak signal during an outage. Plain HTML under 15 KB, system fonts, no script needed, no images. One zone per page: level, probability, since when, witnesses, time of the last check, and a link to refresh.

## Accessibility

- Everything works with a keyboard. The left rail is the accessible equivalent of the map.
- Charts have a text summary of what they show.
- Hit targets are at least 44 px on touch screens.

## Never

- Emoji, stock illustrations, mascots, Halloween props.
- Cards inside cards. Purple gradients. Centered hero sections.
- A logo or brand name of a data source. Credit lines are text.
