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
| `--night` | `#0B0E14` | Page and map background |
| `--panel` | `#121722` | Panels and sheets |
| `--hairline` | `#222A38` | Borders, axes, grid lines |
| `--ink` | `#E8EAF0` | Text |
| `--ink-soft` | `#8D96A8` | Secondary text, units |
| `--light` | `#F2B84B` | Lit zones, normal traces |
| `--watch` | `#F2B84B` | "Watch" outline, dashed |
| `--confirmed` | `#FF4D6D` | "Confirmed" outline, solid, and the fused trace while the level is confirmed |
| `--stale` | `#5B6475` | A covered zone with no usable witness now, always with a hatch pattern |

- A lit zone is filled with `--light` at an opacity that follows its reporting share. A dark zone has no fill.
- A covered zone (one the replay or the feed has data for) always has a hairline outline and its name. Its fill is `--light` at an opacity of 0.15 + 0.85 × lit share while the level is none or watch, and it has no fill while the level is confirmed: the hole in the light. A zone that is not covered is bare land, with no fill, no outline and no name, and one legend line says so.
- State is never carried by colour alone. Watch is a dashed outline plus the word. Confirmed is a solid outline plus the word. Stale is hatched plus the word.
- Text contrast is at least 4.5:1. No gradients, no glow effects, no glass.

## Type

- IBM Plex Sans for text and IBM Plex Mono for every number, time and code. Self-hosted through `@fontsource`. No request to a font service.
- Numbers use tabular figures. A figure never appears without its unit, its source chip and its certainty label (see `data-truth.md`).
- Sizes: 13 px for labels, 15 px for body, 20 px for a zone name, 32 px for the one headline figure of a panel. Nothing larger.

## Layout

Desktop, 1440 wide:

- The map fills the window.
- Left rail, 320 px: zones ordered by level, then by probability. Each row has the zone name, the level in words, the probability and a small trace of the last six hours. The probability of an outage has no interval; the interval belongs to the dark share.
- Right panel, 420 px, when a zone is selected: headline, the fused trace, then one small chart per witness on a shared time axis, then attribution ("power" or "network", with the two figures behind it), then sources with credit lines.
- Bottom bar: time. Live by default. In a replay it is a scrubber with the onset marked.

Phone, 390 wide: map on top, a bottom sheet with the same content in the same order. Nothing scrolls sideways.

The calm state is the normal state and must look finished: "All quiet in N zones", the time of the last check, and the catalogue of replays one tap away.

## Motion

- Nothing loops. No pulsing, no spinners that run for more than a moment, no animated backgrounds.
- A change of state transitions once, in 200 ms or less.
- A replay starts only when the user presses play, advances one bin per step at a stated rate, and stops at the end. It never starts by itself.
- `prefers-reduced-motion` removes every transition.

## Words

- Plain and exact. "Power outage confirmed. Probability 0.93. Dark share 0.15 (0.11 to 0.19). Three independent blocks." No exclamation marks, no drama, no jokes inside the instrument.
- Say what is not known. "No witnesses here" is an answer.
- Sentence case everywhere. Times in UTC with the local time of the zone beside it.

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
