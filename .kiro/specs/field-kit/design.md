# Design Document

## Overview

The field kit adds three pure/CLI pieces around the existing engine, with no change to it yet:

- `packages/compact`: turns a `ZoneResult` into one printable-ASCII line (long or short), decodes a line back, answers a typed query word, and defines the `SentinelReport` type. Pure, like `packages/engine`. It has no encoder or decoder for a sentinel report (the user cut it, OI-11).
- `apps/radio`: a stdin/stdout gateway. One query line in, one or more reply lines out, against a `Source_Client` (a live API or a replay file), with a per-sender and a station rate limit.
- `apps/node`: a CLI that reads whether mains power is present from a file, a command or stdin, turns a confirmed or beat reading into a `SentinelReport`, delivers it to a URL with an on-disk retry queue. It has no radio output and requires `--deliver`.
- `packages/adapters/src/sentinel/`: the adapter that turns parsed `SentinelReport` bodies into the engine's `BatteryReport` shape, added last, as its own folder with its own fixtures and test, after the engine session is closed (Requirement 19).

Everything in this document is static text and pure functions except the two CLIs, which do file, process and network I/O only at their outermost layer, through the small interfaces this document defines, so that every interesting rule is still a pure function under test.

Two documents ship with the code: `docs/RADIO.md` ("not tested on air") and `docs/NODE.md` ("reference design, not built"). Every number either names its source as the setting it is, or is spelled out as an arithmetic step from a named assumption, per `data-truth.md`'s rule that nothing is typed by hand.

## Decisions carried over from the Open Issues

Each Open Issue in requirements.md already states the resolution this design follows (marked "Adopted"); this section only restates the ones with design-level consequences and flags where the user still has a choice.

| Issue | Decision this design implements | Still open for the user |
| --- | --- | --- |
| OI-1 | Short line carries the Kind_Code when confirmed and the `EASING` token when recovering; both marks live in the Format_Tag; drop order interval, then `EASING`, then dark share, never the kind; short alphabet excludes `\|`, `~`, `{`; both byte limits are settings | No |
| OI-2 | Three kind codes (`EL`, `NW`, `UD`) in the short line, kind omitted below `confirmed` | No |
| OI-3 | Dark share dropped only on the no-witness line; unbounded lower bound gets its own token | Whether `fusedDarkShare.value` is meaningful with no witnesses (assumption, stated in code comment and docs, not resolved) |
| OI-4 | `since` and `recovering` carried only while `episode.open` | No |
| OI-5 | Hindsight refused by the Encoder; `Replay_Source` reads `results` only | No |
| OI-6 | `options.origin` drives the Replay_Mark, one token per origin | No |
| OI-7 | Credit lines never in the line; a `CREDITS` query is a new addition beyond the brief | No (closed, decided: `CREDITS` stays as a separate reply) |
| OI-8 | Sender address kept in memory only, never logged, never echoed; no-address traffic shares one bucket | No |
| OI-9 | Gateway adds no station ID; `docs/RADIO.md` says the operator's equipment is responsible | No |
| OI-10 | Node zone is a country code, optional cell suffix; adapter uses the country code only | No |
| OI-11 | Closed (decided: cut). No sentinel report line and no node radio output; the node delivers to a URL and keeps a disk queue. `docs/NODE.md` lists the cut under "Not built" | No |
| OI-12 | Adapter derives `wasCharging` from the previous report of the same `id` | No (Worker-side state keeping is out of scope, flagged for the Worker spec) |
| OI-13 | Queued reports keep their original `t`; the late window still applies at the engine boundary | No |
| OI-14 | Sentinel is a battery family, not a heartbeat family; no `cadenceFloor.sentinel` added | No |
| OI-15 | Engine changes needed are listed, not made (see "Changes this feature does not make") | No |
| OI-16 | All seven listed side effects are named as required edits, performed only after the engine session closes | No |
| OI-17 | Fixtures are synthetic, labelled in a header and in `fixtures/README.md` | No |
| OI-18 | Scoreboard baseline recorded before any adapter change, compared after | No |
| OI-19 | Three packages added to root `workspaces` and `tsconfig.json` references as a standalone step | No |

No decision is left open for the user. One point is an assumption and not a decision: whether `fusedDarkShare.value` is meaningful with no witnesses (OI-3).

## Architecture

```mermaid
flowchart LR
    subgraph compact["packages/compact (pure)"]
        enc[encodeLine]
        dec[decodeLine]
        ans[answerQuery]
        tok[token list]
        srt[SentinelReport type]
    end

    subgraph radio["apps/radio (CLI)"]
        gw[Gateway loop]
        rl[Rate_Limiter]
        api[API_Client]
        rep[Replay_Source]
    end

    subgraph node["apps/node (CLI)"]
        pr[Power_Reader]
        np[Node_Program loop]
        q[Report_Queue file]
        dc[Delivery_Client]
    end

    subgraph adapters["packages/adapters/src/sentinel (added last)"]
        sa[Sentinel_Adapter]
    end

    engine[("packages/engine types\n(import type only)")]

    gw -->|query text| ans
    ans -->|ZoneResult, origin| enc
    api -->|ZoneResult, origin| gw
    rep -->|ZoneResult, origin| gw
    gw --> rl

    pr --> np
    np --> q
    np --> dc
    np -->|type| srt
    sa -->|type| srt
    sa -->|BatteryReport| engine

    compact -. "import type" .-> engine
```

- `packages/compact` depends on `packages/engine` for types only (`import type`), and the engine depends on nothing new. This keeps Requirement 9.2 and the structure rule that the engine never imports from adapters or apps.
- `apps/radio` and `apps/node` depend on `packages/compact` for the line formats and the `Lookup`/`SentinelReport` types, and define their own small interfaces (`Source_Client`, `Delivery_Client`) so the Worker (not built here) can be swapped in later without touching either CLI.
- `packages/adapters/src/sentinel` depends on `packages/compact` for the `SentinelReport` type (Requirement 10.2) and on `packages/engine` for `BatteryReport` (already an adapter-to-engine dependency, like every other adapter).
- No piece here calls the network, the filesystem or the clock except at the named boundaries: `Power_Reader`, `Delivery_Client`, the queue file, and the two `Source_Client` implementations. Everything else takes time and data as arguments, per `tech.md`.

### Build scope and gates (Requirement 24)

Write-scope rule for the build. While build tasks 1 to 18 of `tasks.md` run:

- The implementer writes only to `packages/compact`, `apps/radio`, `apps/node`, `docs/RADIO.md`, `docs/NODE.md`, `.kiro/specs/field-kit`, and the lines of the root `package.json` (`workspaces`) and root `tsconfig.json` (`references`) that register the three workspaces (24.1).
- The implementer changes nothing in `packages/engine`, `packages/adapters`, `packages/catalog-types`, `apps/web`, `scripts/`, `reference/`, `validation/`, `catalog/` or the settings file (24.2).
- A task that needs a write outside those paths stops, changes nothing there, and reports the file and the reason (24.3).
- The implementer makes no commit (24.5).

Gate. The tasks for Requirements 18, 19 and 20 (the Sentinel_Adapter, its registry entry and side effects, and the scoreboard comparison) remain closed and unstarted until the user states that the engine session is done (24.4). Everything below that describes them (the adapter statement, the registry side effects and the scoreboard comparison script, which would live in `scripts/`) is a statement of a later change, not part of build tasks 1 to 18.

## Components and Interfaces

### `packages/compact/src/settings.ts` — Line_Settings

One module, every fixed number of the package, each with its kind (`assumption`, `derived`, `measured`) and a one-line meaning, matching Requirement 1.1 and 23.3:

```ts
export const LINE_SETTINGS = {
  longLineMaxBytes: { value: 200, kind: "assumption", meaning: "Mesh-radio text frame budget; no source found in the repository (OI-1d)." },
  shortLineMaxBytes: { value: 67, kind: "measured", meaning: "APRS message text limit, aprs.org/txt/messages.txt, checked outside the repository (OI-1c)." },
  shortExcludedCharacters: { value: ["|", "~", "{"], kind: "measured", meaning: "Reserved in APRS message text (OI-1c)." },
  formatVersion: { value: 1, kind: "assumption", meaning: "First shipped version of the Answer_Line grammar." },
} as const;
```

Every other module in the package imports these constants; none restates a number (Requirement 1.1).

### Format_Tag grammar

The Format_Tag is the first space-separated token. Its grammar, read left to right, optional parts separated by `.`:

```
FL<version>[.<origin-mark>][.PRV]
```

- `FL1` — Answer_Line, version 1, live origin, not provisional.
- `FL1.REC` — built from a recorded replay bundle (`options.origin === "recorded"`).
- `FL1.SIM` — built from a simulation bundle (`options.origin === "simulation"`).
- `FL1.PRV` — live, provisional (inside the late window).
- `FL1.REC.PRV` — recorded and provisional (the `.PRV` mark follows `ZoneResult.provisional`, Requirement 2.4, whatever the origin).
- Both marks sit in the Format_Tag, which is never dropped, so a replay line or a provisional line never looks final after any drop.

`unknown_version` (Requirement 7.4) is returned whenever the numeral after `FL` is not `1`.

### `encodeLine(result: ZoneResult, size: "long" | "short", options: EncodeOptions): EncodeResult`

```ts
export interface EncodeOptions {
  readonly origin: "live" | "recorded" | "simulation";
}
export type EncodeReason =
  | "hindsight_not_encoded" | "invalid_number" | "invalid_zone" | "line_too_long";
export type EncodeResult = { readonly ok: true; readonly line: string }
  | { readonly ok: false; readonly reason: EncodeReason; readonly field?: string };
```

Field order for the long line, each field a `LABEL=value` or bare keyword token, space-separated (Requirement 4.1):

1. Format_Tag (always)
2. zone (bare, always)
3. time of the bin, `YYYYMMDDTHHMMZ` (bare, always)
4. level, one of `NONE`, `WATCH`, `CONFIRMED` (bare word, Requirement 4.2, always)
5. `KIND=ELECTRICAL|INTERNET|UNDETERMINED` (only when `kind` is not null, Requirement 2.2/2.7)
6. `P<0.00-1.00>` probability (always)
7. `D<0.00-1.00>` dark share, OR `NOWITNESS` in its place (Requirement 2.5)
8. `I<lower>-<upper>` interval, lower is `U` (unbounded token, Requirement 2.6) or a decimal
9. `B<n>` count of supporting blocks (always)
10. `SINCE=<time>` (only while `episode.open`)
11. `EASING` (only while `episode.open` and `episode.recovering`)

Field order for the short line (Requirement 3):

1. Format_Tag, with the Replay_Mark and `.PRV` when they apply (always)
2. zone (always)
3. time of the bin (always)
4. level (always)
5. Kind_Code `EL`, `NW` or `UD`, directly after the level (only when the level is `confirmed` and `kind` is not null, Requirement 3.3)
6. `P<x>` probability (always)
7. `D<x>`, OR `NOWITNESS` in its place together with no interval (Requirement 3.7)
8. `I<lower>-<upper>`, only with a dark share
9. `EASING`, always the last field (only while `episode.open` and `episode.recovering`, Requirement 3.4)

The short line has no `B<n>` and no `SINCE=`.

The short-line drop order (Requirement 3.5) is: the interval (field 8), then `EASING` (field 9), then the dark share (field 7). Each drop happens only as far as needed to fit `shortLineMaxBytes`. The kind code is never dropped, and neither are fields 1 to 6 or the `NOWITNESS` mark (Requirement 3.6). Fields 1 to 6 plus a `NOWITNESS` mark are at most 62 bytes with separators (the last row of the no-witness series below), so they always fit 67 with the longest zone. If they ever did not fit, the Encoder returns `line_too_long` (Requirement 1.6).

The long-line drop order, when the full set still exceeds `longLineMaxBytes`, is: `EASING`, `SINCE=`, `B<n>`, the interval, the dark share or `NOWITNESS`. The Format_Tag, zone, time, level, kind (if present) and probability are required and are never dropped. The worst long line is 116 bytes (below), so this order is a guard and does not run on any valid result under the default setting.

### Worked examples

Every byte count below is the sum of its segments plus one space between fields. A line with `n` fields has `n - 1` spaces. All characters are ASCII, so bytes equal characters. `FL1` is 3 bytes, `.REC`, `.SIM` and `.PRV` are 4 bytes each, and the time `20250428T1035Z` is 14 bytes (8 date, `T`, 4 time, `Z`).

**Long line L1**, Spain, confirmed electrical, open since 10:20, not recovering, three blocks, live:

```
FL1 ES 20250428T1035Z CONFIRMED KIND=ELECTRICAL P0.93 D0.15 I0.11-0.19 B3 SINCE=20250428T1020Z
```

| Segment | Bytes |
| --- | --- |
| `FL1` | 3 |
| `ES` | 2 |
| `20250428T1035Z` | 14 |
| `CONFIRMED` | 9 |
| `KIND=ELECTRICAL` (5 + 10) | 15 |
| `P0.93` | 5 |
| `D0.15` | 5 |
| `I0.11-0.19` | 10 |
| `B3` | 2 |
| `SINCE=20250428T1020Z` (6 + 14) | 20 |
| Fields (10) | 85 |
| Spaces | 9 |
| **Total** | **94** |

94 is within `longLineMaxBytes` = 200.

**Long line L2**, recorded replay, same episode 2 hours later, recovering:

```
FL1.REC ES 20250428T1235Z CONFIRMED KIND=ELECTRICAL P0.64 D0.07 I0.04-0.10 B3 SINCE=20250428T1020Z EASING
```

| Segment | Bytes |
| --- | --- |
| `FL1.REC` (3 + 4) | 7 |
| `ES` | 2 |
| `20250428T1235Z` | 14 |
| `CONFIRMED` | 9 |
| `KIND=ELECTRICAL` | 15 |
| `P0.64` | 5 |
| `D0.07` | 5 |
| `I0.04-0.10` | 10 |
| `B3` | 2 |
| `SINCE=20250428T1020Z` | 20 |
| `EASING` | 6 |
| Fields (11) | 95 |
| Spaces | 10 |
| **Total** | **105** |

The dark share 0.07 is below half of the peak 0.15 (0.075), which is why the episode is recovering.

**Long line, worst case**: zone `XX-999`, both marks, `KIND=UNDETERMINED` (5 + 12 = 17), `B12` (an assumed two-digit block count), unbounded or bounded interval at its longest (`I0.11-0.19`, 10), `SINCE=` and `EASING`: fields 11 + 6 + 14 + 9 + 17 + 5 + 5 + 10 + 3 + 20 + 6 = 106, plus 10 spaces = **116** bytes, within 200.

**Short line S1**, same result as L1:

```
FL1 ES 20250428T1035Z CONFIRMED EL P0.93 D0.15 I0.11-0.19
```

| Segment | Bytes |
| --- | --- |
| `FL1` | 3 |
| `ES` | 2 |
| `20250428T1035Z` | 14 |
| `CONFIRMED` | 9 |
| `EL` | 2 |
| `P0.93` | 5 |
| `D0.15` | 5 |
| `I0.11-0.19` | 10 |
| Fields (8) | 50 |
| Spaces | 7 |
| **Total** | **57** |

57 is within `shortLineMaxBytes` = 67, so nothing is dropped.

**Short line S2**, same as L2 (recorded, recovering). The full line is 68 bytes, one over the limit, so the interval is dropped:

```
before: FL1.REC ES 20250428T1235Z CONFIRMED EL P0.64 D0.07 I0.04-0.10 EASING   (68)
after:  FL1.REC ES 20250428T1235Z CONFIRMED EL P0.64 D0.07 EASING              (57)
```

| Segment | Bytes |
| --- | --- |
| `FL1.REC` | 7 |
| `ES` | 2 |
| `20250428T1235Z` | 14 |
| `CONFIRMED` | 9 |
| `EL` | 2 |
| `P0.64` | 5 |
| `D0.07` | 5 |
| `I0.04-0.10` | 10 |
| `EASING` | 6 |
| Fields (9) | 60 |
| Spaces | 8 |
| **Total before the drop** | **68** |
| After dropping `I0.04-0.10` and one space: 68 - 10 - 1 | **57** |

**Short line S3**, watch, live, no kind, no open-episode field:

```
FL1 ES 20250428T1025Z WATCH P0.58 D0.04 I0.01-0.09
```

Fields: 3 + 2 + 14 + 5 + 5 + 5 + 10 = 44, plus 6 spaces = **50** bytes.

**Short line S4**, no witnesses, level none:

```
FL1 ES 20250428T1035Z NONE P0.00 NOWITNESS
```

Fields: 3 + 2 + 14 + 4 + 5 + 9 = 37, plus 5 spaces = **42** bytes.

### The worst-case series (Requirement 3.8, 3.9)

Example ZoneResult: zone `XX-999`, origin `simulation`, provisional, level `confirmed`, kind `electrical`, a recovering open episode, a bounded interval.

| Segment | Text | Bytes |
| --- | --- | --- |
| Format_Tag | `FL1.SIM.PRV` (3 + 4 + 4) | 11 |
| Zone | `XX-999` | 6 |
| Time | `20250428T1035Z` | 14 |
| Level | `CONFIRMED` | 9 |
| Kind_Code | `EL` | 2 |
| Probability | `P1.00` | 5 |
| Dark share | `D0.15` | 5 |
| Interval | `I0.11-0.19` | 10 |
| Recovery_Token | `EASING` | 6 |

| Step | Fields left | Field bytes | Spaces | Line |
| --- | --- | --- | --- | --- |
| Before any drop | 9 | 68 | 8 | **76** |
| Drop the interval (-10, -1 space) | 8 | 58 | 7 | **65** |
| Drop `EASING` as well (-6, -1 space) | 7 | 52 | 6 | **58** |
| Drop the dark share as well (-5, -1 space) | 6 | 47 | 5 | **52** |

The Encoder returns the 65-byte line, because 76 exceeds 67 and 65 does not (Requirement 3.8). 52 is the least a confirmed line can be: Format_Tag, zone, time, level, kind and probability.

With the no-witness mark in place of the dark share and the interval (Requirement 3.9):

| Step | Fields | Field bytes | Spaces | Line |
| --- | --- | --- | --- | --- |
| Tag 11, zone 6, time 14, level 9, kind 2, `P1.00` 5, `NOWITNESS` 9, `EASING` 6 | 8 | 62 | 7 | **69** |
| Drop `EASING` (-6, -1 space) | 7 | 56 | 6 | **62** |

The Encoder returns the 62-byte line. `NOWITNESS` is never dropped.

With an unbounded lower bound the interval is `IU-0.19` (1 + 1 + 1 + 4 = 7 bytes). The full line is 68 - 3 = 65 field bytes plus 8 spaces = **73**. After the first drop it is the same 58 + 7 = **65** as above.

### Final grammar of both lines

ABNF-like (RFC 5234 style). Literals are case-sensitive and upper case. Every line is `%x20-7E` only, has no line break, and a single `SP` between fields. `<` `>` text is an explanation, not syntax.

```
answer-line = long-line / short-line

long-line   = tag SP zone SP time SP level [SP kind-word] SP prob
              [SP share] [SP blocks] [SP since [SP easing]]
short-line  = tag SP zone SP time SP level [SP kind-code] SP prob
              [SP share] [SP easing]

tag         = "FL" 1*DIGIT [".REC" / ".SIM"] [".PRV"]
zone        = 2UPPER / 2UPPER "-" 1*3(UPPER / DIGIT)
time        = 8DIGIT "T" 4DIGIT "Z"
level       = "NONE" / "WATCH" / "CONFIRMED"
kind-word   = "KIND=" ("ELECTRICAL" / "INTERNET" / "UNDETERMINED")
kind-code   = "EL" / "NW" / "UD"
prob        = "P" unit
share       = "NOWITNESS" / (dark [SP interval])
dark        = "D" unit
interval    = "I" ("U" / unit) "-" unit
blocks      = "B" 1*2DIGIT
since       = "SINCE=" time
easing      = "EASING"
unit        = ("0" / "1") "." 2DIGIT          ; value from 0.00 to 1.00
```

Rules the grammar does not show:

- `kind-word` (long) appears when `kind` is not null. `kind-code` (short) appears only when the level is `CONFIRMED` and `kind` is not null. `EL` is `electrical`, `NW` is `internet_disruption`, `UD` is `undetermined`. Neither appears when `kind` is null.
- `easing` appears only while `episode.open` and `episode.recovering` are both true. In the long line it follows `since`, so a long line that dropped `since` has dropped `easing` first.
- `share` is `NOWITNESS` exactly when `note` is "No witnesses here". Otherwise it is `dark`, with `interval` unless dropped. An `interval` never appears without `dark`.
- `.REC` is origin `recorded`, `.SIM` is origin `simulation`, no origin mark is `live`. `.PRV` follows `ZoneResult.provisional`.
- Short line only: no character of `shortExcludedCharacters` (`|`, `~`, `{`) appears. No token of the grammar contains one.
- Short line drop order: `interval`, then `easing`, then `dark`. `kind-code` and `NOWITNESS` are never dropped. Long line drop order: `easing`, `since`, `blocks`, `interval`, `share`.
- Bounds: long line at most 200 bytes (worst case 116). Short line at most 67 bytes (worst case 76 before drops, 65 after).
- The Decoder reads both forms with one parser. `kind-word` and `kind-code` both give the same `kind` in `LineFields`.
- `unknown_version` is returned when the digits after `FL` are not `1`.

The unreachable line (`FL1 UNREACHABLE AGE=42M`, `FL1 UNREACHABLE NOCACHE`) and the rate-limit line (`FL1 WAIT 400S`) are separate fixed forms of the Gateway replies and are not Answer_Lines.

### `decodeLine(line: string): DecodeResult`

```ts
export type DecodeReason =
  | "unknown_version" | "bad_character"
  | "missing_field" | "repeated_field" | "field_out_of_order" | "field_out_of_range";
export interface LineFields {
  readonly formatVersion: number;
  readonly origin: "live" | "recorded" | "simulation";
  readonly provisional: boolean;
  readonly zone: string;
  readonly bin: number; // UTC epoch seconds, minute resolution
  readonly level: "none" | "watch" | "confirmed";
  readonly kind: "electrical" | "internet_disruption" | "undetermined" | null;
  readonly pOutage: number;
  readonly darkShare: number | null; // null when NOWITNESS
  readonly noWitness: boolean;
  readonly intervalLower: number | null; // null = unbounded (the U token), present only if interval was carried
  readonly intervalUpper: number | null;
  readonly supportingBlocks: number | null;
  readonly since: number | null;
  readonly recovering: boolean;
}
export type DecodeResult = { readonly ok: true; readonly fields: LineFields }
  | { readonly ok: false; readonly reason: DecodeReason; readonly field?: string };
```

A reason that names the field (Requirement 7.6, e.g. `field_out_of_order` with `field: "level"`) is returned for any malformed, repeated, missing, or out-of-order token; the function never throws (Requirement 7.1), and it accepts any string, including ones with bytes outside 0x20–0x7E, returning `bad_character` rather than reading past them (Requirement 7.5).

### `printLine(fields: LineFields): string` and the round trip

Requirement 7.3 requires a printer that is the Decoder's left inverse composed with itself: `decodeLine(printLine(fields))` returns the same `fields`. This design builds `printLine` as the common core that `encodeLine` also calls internally (it assembles the same tokens from a `LineFields`-shaped intermediate value), so the encoder and the printer cannot drift apart — there is exactly one function that turns a fields object into tokens, and `encodeLine` is `buildFields(result, options) → printLine`.

### `answerQuery(text: string, lookup: Lookup): readonly string[]`

```ts
export interface Lookup {
  resultFor(zone: string): { result: ZoneResult; origin: "live" | "recorded" | "simulation" } | null;
  openZones(): readonly string[];
  creditLinesFor(zone: string): readonly string[];
}
```

Normalisation (Requirement 8.6) happens first: trim, collapse internal whitespace to single spaces, uppercase. Query words (Requirement 8, exported as `QUERY_WORDS` so `docs/RADIO.md` can reproduce them per Requirement 21.4):

| Typed text | Meaning | Reply |
| --- | --- | --- |
| `<ZONE>` | long line for a zone | one `Long_Line`, or the no-answer line if `Lookup.resultFor` returns null |
| `<ZONE> SHORT` | short line for a zone | one `Short_Line` |
| `<ZONE> CREDITS` | credit lines of a zone | one line per entry of `creditLinesFor(zone)`, each copied verbatim from `docs/SOURCES.md` |
| `HELP` | lists the query words | one line, within `longLineMaxBytes` |
| `OPEN` | zones with an open episode | one line, zone codes space-separated, truncated with a trailing `+<n>` count when it would not fit (Requirement 8.4) |
| anything else, including empty, control characters, >10,000 chars | not understood | one line that states how to ask (Requirement 8.7/8.9) |

`answerQuery` never throws (Requirement 8.9) and passes `origin` from the `Lookup` result through to `encodeLine` (Requirement 8.10). Every line it returns satisfies the size for its kind (Requirement 8.11): `HELP`, `OPEN` and the not-understood/no-answer lines are long-sized; `CREDITS` lines are not bounded by either limit in the requirements text, so this design bounds each one at `longLineMaxBytes` too, since a credit line (Requirement 9, "27 bytes or more") always fits there and the package should not introduce a third limit.

Because `Lookup` is defined in `packages/compact` and has no implementation there (per the Glossary), the package ships only the interface and a documented in-memory test double for its own tests; the Gateway supplies the real implementations in `apps/radio`.

### Token list and the abbreviations table `docs/RADIO.md` reproduces

`packages/compact` exports `TOKEN_LIST: readonly { token: string; label: string; meaning: string }[]`, generated from one object literal that both the Encoder/Decoder and a `docs/RADIO.md`-generation step read, so the cross-check of Requirement 4.5 (a test fails if the two lists disagree) is "the doc was built from this export" rather than "two hand-written lists happen to match". The table itself:

| Token | Label | Meaning |
| --- | --- | --- |
| `FL1` | Format_Tag | Answer_Line, format version 1, live |
| `.REC` | Replay_Mark (Format_Tag) | Answer_Line built from a recorded replay bundle, for example `FL1.REC` |
| `.SIM` | Replay_Mark (Format_Tag) | Answer_Line built from a simulation bundle, for example `FL1.SIM` |
| `.PRV` | Provisional mark (Format_Tag) | Provisional: inside the one-hour late window, may still change |
| `NONE` | level | No outage evidence |
| `WATCH` | level | One correlation block has crossed its threshold |
| `CONFIRMED` | level | Two or more independent blocks have crossed |
| `KIND=ELECTRICAL` | kind | Attributed to an electrical outage ("power outage" / "blackout" only here) |
| `KIND=INTERNET` | kind | Attributed to an internet-only disruption |
| `KIND=UNDETERMINED` | kind | Attribution test has not crossed either threshold |
| `EL` | Kind_Code (short line) | Kind `electrical`; "power outage" / "blackout" only here |
| `NW` | Kind_Code (short line) | Kind `internet_disruption` |
| `UD` | Kind_Code (short line) | Kind `undetermined` |
| `P<x>` | probability | Probability of an outage, 0.00–1.00 |
| `D<x>` | dark share | Fused dark share, 0.00–1.00 |
| `NOWITNESS` | dark share | No witness family has data for this zone (replaces `D<x>`) |
| `I<lo>-<hi>` | interval | Dark share interval, two decimals |
| `IU-<hi>` | interval | Dark share interval with an unbounded lower bound |
| `B<n>` | blocks | Count of independent correlation blocks supporting the result |
| `SINCE=<time>` | since | UTC time the open episode began |
| `EASING` | Recovery_Token (both sizes) | Fused dark share has fallen below half its peak, episode still open |

`docs/RADIO.md` prints this exact table, generated, not typed (Requirement 21.3). The table holds no two equal tokens, and no Kind_Code or the Recovery_Token starts with `REC`, `SIM` or `PRV` (Requirement 4.6); a test checks both.

### `apps/radio` — Gateway

`src/gateway.ts`: reads stdin line by line (Node 24 readline over `process.stdin`), one reply block per input line, written in order (Requirement 11.1). Tab-splitting for the Sender_Address happens before anything else touches the line (Requirement 11.2); the Sender_Address never appears in a reply and is passed to the `Rate_Limiter` only (Requirement 11.3, 13.6).

```ts
export interface SourceClient {
  lookupFor(clock: () => number): Lookup;      // built fresh per query so origin/time stay consistent
  unreachable(): { reachable: false; lastAnswerAgeSeconds: number | null } | { reachable: true };
}
```

Two implementations, in one file per Requirement 12.7 (`apps/radio/src/sources.ts`), alongside the `Lookup` consumer code:

- `ApiClient(url, fetchImpl)`: calls the deployment's JSON API (`fetch`, Node 24 built-in, no new dependency) and builds a `Lookup` over the returned `ZoneResult`s with `origin: "live"`. Tests use a fake that implements only the transport (an object with a `fetch`-shaped function), per Requirement 12.7.
- `ReplaySource(bundle: ReplayBundle, at: () => number)`: validates with `validateReplayBundle` at construction, and for a given zone picks the latest bin at or before `at()` from `bundle.results` (never `bundle.hindsight`, OI-5); reports `origin: bundle.kind` (`"recorded"` or `"simulation"`). If `at()` is before `bundle.bins[0]`, `resultFor` returns null and `answerQuery`'s existing no-answer path (Requirement 8.8) handles it — this also satisfies Requirement 12.5 without a separate code path.

CLI argument parsing uses `util.parseArgs` (Node 24, Requirement 23.4). Exactly one of `--api <url>` or `--replay <file> --at <time>` must be given; both-or-neither exits with code 2 and one stderr line naming the two valid invocations (Requirement 12.6). Input lines longer than `maxInputBytes` (setting, default 512) are answered with the not-understood line without being parsed further (Requirement 11.5). On EOF the Gateway drains any buffered output and exits 0 (Requirement 11.6). The Gateway writes to stdout only inside the per-input-line reply; with no input it is silent for as long as the process runs (Requirement 12.8).

### Rate limiting

`src/rate-limiter.ts`:

```ts
export interface RateLimiterSettings {
  readonly perSenderMaxReplies: number;   // default 20
  readonly perSenderWindowSeconds: number; // default 600
  readonly stationMaxReplies: number;      // default 120
  readonly stationWindowSeconds: number;   // default 600
}
export class RateLimiter {
  constructor(settings: RateLimiterSettings, clock: () => number);
  checkAndCount(sender: string | null): "ok" | "sender_limited" | "station_limited";
}
```

Sliding-window counting keyed by sender id (an anonymous constant key, e.g. `""`, when no address was given — Requirement 13.7) kept in a `Map<string, number[]>` of reply timestamps, trimmed to the window on each check (Requirement 13.6: in-memory only, nothing written to disk, stdout, stderr or a log). `"sender_limited"` makes the Gateway write one rate-limit line (`FL1 WAIT <seconds>S`, at most `shortLineMaxBytes`, Requirement 13.2) and that line itself counts against the station limit (Requirement 13.4). `"station_limited"` makes the Gateway write an empty line and nothing else (Requirement 13.3) — no rate-limit text, so the pipe stays one line per query without disclosing anything on air once the station cap is hit. The clock is injected (Requirement 13.5); tests use a fake clock that advances by hand.

**Hand-computed example** (Requirement 23.2): `perSenderMaxReplies = 2`, `perSenderWindowSeconds = 600`, clock starts at `t = 0`. Sender `A` queries at `t = 0` (reply 1, count 1), `t = 100` (reply 2, count 2), `t = 200` (third query: count would be 3 > 2, so `sender_limited`, reply is `FL1 WAIT 400S` — 600 − 200 = 400 seconds until the oldest counted reply at `t = 0` falls out of the window). At `t = 601` the first timestamp has aged out, so a new query from `A` returns `"ok"` again.

### Source unreachable

Requirement 14 describes two distinct replies and this design keeps them as two functions so neither can leak a level, probability or dark share by accident:

- `encodeUnreachableLine(ageMinutes: number | null): string` (re-exported from `packages/compact`, Requirement 14.6, within `shortLineMaxBytes`): states only that the source is unreachable and the age of the last answer, or that there is none. `FL1 UNREACHABLE AGE=42M` when an earlier answer exists; `FL1 UNREACHABLE NOCACHE` when `ageMinutes` is null (Requirement 14.2). Neither form carries `P`, `D` or a level token (Requirement 14.3).
- `encodeCachedAnswerLine(line: string, ageMinutes: number): string`: when the Gateway chooses to repeat a cached `Long_Line`/`Short_Line` (age at or below `maxCachedAnswerSeconds`), it prefixes the age so the figure is read as old before the figure itself, e.g. `AGE=12M FL1 ES 20250428T1035Z CONFIRMED ...` (Requirement 14.5). This function only concatenates; it does not re-derive the age.

The Gateway decides which of the two to call: unreachable **and** no cached answer, or cached answer older than `maxCachedAnswerSeconds` (default 3600, a Gateway setting) → `encodeUnreachableLine`; unreachable **and** a fresh-enough cached answer → `encodeCachedAnswerLine` (Requirement 14.4 — the stale cached answer is never repeated, only its absence is reported via `encodeUnreachableLine`).

### `apps/node` — Node_Program

`src/power-reader.ts`:

```ts
export type Reading = "present" | "absent" | "unknown";
export interface PowerReaderIO {
  readFile(path: string): string | null;              // null = unreadable
  runCommand(command: string): number | null;          // exit code, null = could not start
  readLine(): string | null;                           // from stdin, null = EOF/no line yet
}
export function readPower(source: PowerSource, io: PowerReaderIO): Reading;
```

`PowerSource` is a discriminated union over the three `--power-*` options (Requirement 15.1–15.3); exactly one may be configured, checked at startup (Requirement 15.6, exit code 2 otherwise). Any failure mode — unreadable file, command that cannot start or exits outside {0,1}, a stdin line that is not `"1"` or `"0"` — maps to `"unknown"`, never `"absent"` (Requirement 15.4). `io` is the injected fake for tests (Requirement 15.8); the real implementation in `main.ts` wraps `node:fs`, `node:child_process` and `node:readline`.

`src/debounce.ts`: `DebounceTracker` holds the last *known* reading (never `"unknown"`) and a run-length of the current candidate reading; it requires `debounceReads` (setting, default 3) consecutive identical readings that differ from the last known one before it reports a change (Requirement 15.7). An `"unknown"` reading resets no counter and produces no report on its own (Requirement 15.5 — the Node_Program writes one stderr diagnostic line and otherwise does nothing that tick).

`src/reports.ts`:

```ts
export interface SentinelReport {
  readonly charging: boolean; // true = mains present
  readonly t: number;         // UTC epoch seconds
  readonly id: string;
  readonly zone: string;      // country code, optionally "<CC>-<cell>"
}
```

This is the one place `SentinelReport` is defined (Requirement 10.1 assigns this to `packages/compact`, so this design puts the *type* in `packages/compact/src/sentinel-report.ts` and has both `apps/node` and `packages/adapters/src/sentinel` import it from there — `apps/node/src/reports.ts` only builds values of that imported type). A `Change_Report`'s `t` is the time of the first confirming read, not the time the debounce finished (Requirement 16.1); a `Beat_Report` fires every `beatSeconds` (setting, default stated in `docs/NODE.md`, see below) while the known reading is unchanged (Requirement 16.2). The `id` is created once with `crypto.randomUUID()` (Node 24 built-in, no dependency) and persisted in a local id file read at startup (Requirement 16.4); `--zone` is validated against the country-code-or-country-code-plus-cell grammar at startup, exit code 2 on anything shaped like an address or coordinates (Requirement 16.5). Nothing but `charging`, `t`, `id`, `zone` is ever placed on a `SentinelReport` (Requirement 16.3), and the program is a pure function of its readings and clock in the sense that feeding the same sequence of debounced readings and timestamps twice (through fakes) yields the same reports byte for byte (Requirement 16.8).

### Report_Queue

`src/queue.ts`. On-disk format: one JSON object per line (NDJSON), newest-appended-last, so "oldest first" is "read top to bottom":

```json
{"kind":"beat","report":{"charging":true,"t":1745830800,"id":"3f9a...","zone":"ES"}}
{"kind":"change","report":{"charging":false,"t":1745834400,"id":"3f9a...","zone":"ES"}}
```

- `queueMaxReports` (setting, default 200) bounds the file by line count, enforced on every append.
- Eviction on overflow: scan for the oldest line with `"kind":"beat"` and drop it; only when no beat line exists does the oldest `"kind":"change"` line get dropped (Requirement 17.7).
- Draining (Requirement 17.5): read top to bottom, attempt delivery of each in order, stop and keep the remainder on the first failure; successfully delivered lines are removed by rewriting the file without them (atomic via write-to-temp-then-rename, no third-party dependency, `node:fs`).
- A delivery that fails because the link is down or the server returns `>= 500` keeps the report queued (Requirement 17.3); a `4xx` response drops it and increments an in-memory "rejected" counter, logged to stderr at exit (Requirement 17.4).
- `retryBackoffSeconds` (setting, default 30) is the minimum wait between the end of one delivery attempt loop and the start of the next (Requirement 17.9); each retry resends the exact same `{id, t}` pair so a receiver can deduplicate (Requirement 17.10).
- A damaged or unreadable queue file (JSON parse failure on any line, or the file missing when a previous run is known to have had one — detected by trying to read and catching) makes the program start with an empty in-memory queue and write one stderr diagnostic; the on-disk file is left untouched until the next successful write, so a corrupt file is never silently deleted by this step alone (Requirement 17.8).

**Hand-computed example** (Requirement 23.2): `queueMaxReports = 3`. Queue holds `[beat@100, change@200, beat@300]`. A new `beat@400` arrives while the link is down: queue is full, oldest beat (`beat@100`) is dropped, queue becomes `[change@200, beat@300, beat@400]`. Another beat `beat@500` arrives: oldest beat is `beat@300`, dropped: `[change@200, beat@400, beat@500]`. A `change@600` arrives: queue full, but no beat is older than it in priority terms — the rule only says drop the oldest beat first; `beat@400` (the oldest remaining beat) is dropped: `[change@200, beat@500, change@600]`. If instead every remaining entry were a `change`, the oldest `change` would be dropped only then.

### Delivery

```ts
export interface DeliveryClient {
  send(report: SentinelReport): Promise<{ status: number } | { networkError: true }>;
}
```

`--deliver <url>` wraps `fetch` (Node 24, no dependency) behind this interface; tests use a fake `DeliveryClient` (Requirement 17.1). `--deliver` is required: without it the program exits with code 2 and one line on stderr that states how to start it (Requirement 17.2). The Delivery_Client and the Report_Queue are the only outputs of a Sentinel_Report. The node has no radio output and no `--radio-line` option (OI-11).

### Power budget inputs for `docs/NODE.md`

This design does not compute the budget here (that belongs in the doc itself, Requirement 22.3), but it fixes the settings the budget draws on so the doc's arithmetic has named inputs instead of invented ones: `beatSeconds` (default 600, 10 minutes — a setting, not a measurement), `debounceReads` (default 3), `queueMaxReports` (default 200), `retryBackoffSeconds` (default 30). Any transmit time or link rate in the budget is an assumption named as such in the doc, never a measurement. There is no node radio line and so no line length in the budget.

### `docs/NODE.md`: the "Not built" section (Requirement 22.8)

`docs/NODE.md` lists two items under the heading "Not built":

- the node's compact report line (a sentinel report as a line of text for a radio link), and
- the node's radio output.

The section says the user cut both, that the node delivers to a URL and keeps a disk queue only, and that `packages/compact` has no encoder or decoder for a sentinel report. It makes no claim that either was designed in detail or tested.

### `packages/adapters/src/sentinel/` — Sentinel_Adapter (statement, not an edit — added after Requirement 19.8's gate opens)

This folder does not exist yet and this design does not create it; it specifies what the folder will contain so that when the engine session closes, the implementer has a target that needs no further design work. Its shape follows the pattern already used by every other adapter folder (e.g. `packages/adapters/src/sensor-community/`):

- `adapter.ts` exporting `parseSentinelReports(bodies: readonly unknown[], context?: AdapterContext): AdapterResult<DeviceWitness>` — chosen as `DeviceWitness`-shaped because the engine's `batteryCounts`/`BatteryReport` pipeline (see `packages/engine/src/evidence/device-evidence.ts` and `packages/engine/src/attribution/weights.ts`) already consumes `BatteryReport[]`, not a new observation kind; the adapter's job is parse-and-group, matching Requirement 18.1.
- For each parsed body: JSON-parse it; a parse failure returns `AdapterError{code: "malformed"}` for that call (Requirement 18.4); a body whose shape does not match `{charging: boolean, t: number, id: string, zone: string}` with no extra keys returns `AdapterError{code: "unexpected_shape"}` for that call.
- Within a batch of otherwise well-shaped reports, a single report with a missing/mistyped field, an extra unknown field, a negative or non-integer `t`, or a zone that is not a bare ISO 3166-1 alpha-2 code (the adapter uses the country-code portion only, ignoring any `-<cell>` suffix per OI-10) is skipped and counted in `SkipReport.byReason` under a named reason such as `"bad_zone"`, `"bad_t"`, `"unexpected_field"` (Requirement 18.5); `SkipReport.read = kept + skipped` (already the shape of `SkipReport` in `packages/adapters/src/types.ts`).
- Reports with the same `(id, t)` pair are counted once (Requirement 18.6) — the adapter de-duplicates by that pair before grouping.
- Per `(zone, id)`, reports are sorted by `t` ascending; `wasCharging` of report *n* is the `charging` value of report *n−1* for that same `id` (OI-12); the first report for an `id` produces no `BatteryReport` at all, because there is no previous state to compare (Requirement 18.2).
- The resulting `DeviceWitness.events` (or a battery-shaped equivalent, see "Changes this feature does not make" below for why the exact engine-facing shape cannot be finalised yet) never carries the `id` in any field documented as display-facing; `id` is a grouping key only (Requirement 18.8).
- No `node:` import, no `fetch`, no `Date.now()` (Requirement 18.7, enforced by the existing `boundaries.test.ts` pattern once the folder is added to its scan — that test already walks every adapter folder recursively, so no change to `boundaries.test.ts` itself is needed).
- The function returns a result object for every input, including empty arrays and arrays of garbage, and throws for none (Requirement 18.9).
- `fixtures/sentinel/` holds hand-built, synthetic JSON files (no recorded event has sentinel data, OI-17); a header comment in each file and a row in `fixtures/README.md` state `"Synthetic. No recorded blackout sentinel data exists yet."`; a `contract.test.ts` iterates every file in that directory and asserts `parseSentinelReports` returns `ok: true` with a non-throwing result, matching the pattern of e.g. `packages/adapters/src/ripe-atlas/contract.test.ts` (Requirement 18.10).

### Changes this feature does not make, named per Requirement 19.7

The following are the exact engine-side changes a sentinel family would need. None is made by this feature; each is reported here, with its file, so the engine owner can act on it later (Requirement 19.6, 19.8):

1. **`packages/adapters/src/types.ts`** (shared adapters file, in scope per Requirement 19.4's allow-list) — none of the four existing witness kinds (`DeviceWitness`, `LevelWitness`, `HeartbeatWitness`) is `BatteryReport`-shaped; `AdapterResult<W>`'s type parameter `W extends DeviceWitness | LevelWitness | HeartbeatWitness` would need widening to include a new union member, e.g. `BatteryWitness { kind: "battery"; reports: readonly BatteryReport[] }`, so the Sentinel_Adapter has a return type that is not a lossy reuse of `DeviceWitness`. This is listed in Requirement 19.4 as "widening the witness type parameter of `AdapterResult`" and is therefore in scope for this feature's own change, but only once the shape is agreed — this design flags that the adapter's `DeviceWitness`-shaped placeholder above is provisional pending that decision.
2. **`packages/adapters/src/registry/witness-registry.ts`** (also in the Requirement 19.4 allow-list) — `FamilyId` gains `"sentinel"` (or similar), `BlockId` gains a matching block id, `RegistryEntry.id` gains `"sentinel"`, `RegistryEntry.kind` gains a `"battery"` value (new, since today's three kinds are `"device" | "level" | "heartbeat"` and none fits a change-driven, non-heartbeat battery signal per OI-14), and one new `FamilyDeclaration` entry with `detects: false` (per Requirement 19.3, unless the engine owner states otherwise in writing) and `feedsAttribution: true`.
3. **`packages/engine/src/types/witness.ts`** — `Observation` has no battery member; a sentinel-derived signal cannot become evidence through today's `DeviceObservation | LevelObservation | RoutesObservation` union. The engine would need either a fourth `Observation` member or a dedicated ingestion path that bypasses `Observation` and feeds `AttributionInput.batteryChange` directly (the latter is closer to how `batteryChanged` already works in `packages/engine/src/attribution/weights.ts:114`, which reads `BatteryReport[]` directly, not an `Observation`). **Not verified**: whether any existing function turns `Observation`s into `AttributionInput.batteryChange`, or whether a caller is expected to call `batteryChanged` directly and set the field itself (OI-15 flags this as unverified; this design does not resolve it).
4. **`packages/engine/src/zone-update.ts:77`** — currently hard-codes `weights: { routes: w.value, battery: null }`. Wiring a real sentinel family through means replacing the hard-coded `null` with a computed `YesNoWeights` (see `packages/engine/src/attribution/weights.ts`), which needs reference counts (Requirement per `science.md`: "every weight in attribution comes from counts in `reference/` ... or is one half when no reference case exists"). With no reference blackout carrying sentinel data (OI-17), the weight would have to start at one half on both sides, i.e. zero evidence, until a real event is captured and `reference/` is extended — and `reference/` is read-only for the agent per the structure rule, so this step needs a human to add data, not just code.
5. **Settings file** (named in `science.md` as holding every fixed number of the model) — a `cadenceFloor.sentinel` entry is explicitly *not* added by this feature (Requirement 19.3), because the family is a battery/change family, not a heartbeat family (OI-14); no other settings addition is needed for a `detects: false` family, since such a family contributes no onset evidence (piece 6 of the model) by construction.
6. **`reference/`** — read-only for this feature; a real sentinel-witnessed blackout would need to be captured and added before the attribution weight in point 4 can be anything other than one half.
7. Any of the above that touches `.kiro/steering/science.md` itself (for example, formally classifying the sentinel family's evidence rule) is also out of scope; Requirement 19.6 requires stopping and reporting rather than editing it.

Per Requirement 19.6, the implementer stops at the boundary of `packages/engine`, `reference/`, `.kiro/steering/` and the settings file, and reports exactly these seven points rather than writing the code.

### Registry and workspace side effects (Requirement 19.5, 19.2, OI-16, OI-19), as a statement of what will change, when the engine session is closed

Items 1 to 6 are listed, not performed, by this design phase. Their tasks (Requirements 18, 19 and 20) stay closed and unstarted until the user states that the engine session is done (Requirements 19.8, 24.4). Item 7 is not gated: it is inside the write scope of Requirement 24.1 and is done by a build task.

1. `packages/adapters/src/registry/witness-registry.test.ts` — the asserted id set grows from seven to eight (the exact list plus `"sentinel"`).
2. `mcp/outage-lab/src/list-tools.test.ts` — the asserted count changes from `toHaveLength(7)` to `toHaveLength(8)`.
3. `docs/SOURCES.md` — one new row for the sentinel witness, added **before** the registry entry that cites it (Requirement 19.2's ordering), stating this is the observatory's own witness, not a third-party source, with whatever licence note applies to data the project collects itself (likely "no third-party licence; collected under the sentinel privacy rules of `privacy.md`").
4. `docs/KIRO.md` — the `mcp-docs` generated section is regenerated via `npm run mcp:docs` (already a root script) once the registry has eight entries.
5. `packages/adapters/src/robustness.property.test.ts` — the parser table gains one row for `parseSentinelReports` (per the "extending the parser table" item of Requirement 19.4's allow-list), generated from the same style of truncated-input generator already used for the other seven parsers.
6. `packages/adapters/src/index.ts` — adds the sentinel adapter's exports (`parseSentinelReports`, any exported skip-reason constants), matching the existing export style (e.g. `export { parseSensorArchive, parseSensorLive } from "./sensor-community/adapter.js";`).
7. Workspace wiring (OI-19, not an engine or adapters change): root `package.json` `workspaces` gains `"packages/compact"`, `"apps/radio"`, `"apps/node"`; root `tsconfig.json` `references` gains the matching three `{ "path": ... }` entries. `vitest.config.ts` already covers `packages/*/src/**` and `apps/*/src/**`, so no change there.

### Scoreboard comparison (Requirement 20, gated)

This task stays closed with the other gated tasks (Requirement 24.4). It writes to `scripts/` and `validation/`, which build tasks 1 to 18 never touch (Requirement 24.2).

A small script, `scripts/compare-scoreboard.ts` (or a Vitest test under `scripts/`), takes two `validation/scoreboard.json`-shaped objects, strips `generatedAt` from both, and does a deep-equal; on mismatch it prints every differing JSON path (Requirement 20.4). The baseline is captured as a git-tracked snapshot file, e.g. `validation/scoreboard.baseline.json`, written once before the first `packages/adapters` change (Requirement 20.1) and compared against the freshly regenerated `validation/scoreboard.json` after the last change (Requirement 20.2). A `settingsHash` mismatch is reported like any other field, not specially handled, since Requirement 20.3 treats it the same as every other differing field.

## Data Models

```mermaid
classDiagram
    class EncodeOptions {
        +origin: "live"|"recorded"|"simulation"
    }
    class LineFields {
        +formatVersion: number
        +origin: string
        +provisional: bool
        +zone: string
        +bin: number
        +level: string
        +kind: string|null
        +pOutage: number
        +darkShare: number|null
        +noWitness: bool
        +intervalLower: number|null
        +intervalUpper: number|null
        +supportingBlocks: number|null
        +since: number|null
        +recovering: bool
    }
    class SentinelReport {
        +charging: bool
        +t: number
        +id: string
        +zone: string
    }
    class QueueEntry {
        +kind: "beat"|"change"
        +report: SentinelReport
    }
    class RateLimiterSettings {
        +perSenderMaxReplies: number
        +perSenderWindowSeconds: number
        +stationMaxReplies: number
        +stationWindowSeconds: number
    }
    QueueEntry --> SentinelReport
```

`SentinelReport` is defined exactly once, in `packages/compact/src/sentinel-report.ts`, and imported by `apps/node` and (per the statement above) by the future `packages/adapters/src/sentinel/adapter.ts` (Requirement 10.1, 10.2). `LineFields` and `SentinelReport` are unconnected types: no line format carries a sentinel report.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

This feature applies property-based testing to `packages/compact` (pure encode/decode/query logic), the Gateway's `RateLimiter`, and the Node_Program's debounce and `Report_Queue` — all pure, input-varying logic. It does not apply to CLI wiring, the power-reader's I/O mapping, delivery-outcome handling, or documentation content; those are covered by example-based and integration tests in the Testing Strategy section.

**Only two properties are required** (Requirement 23.1). Both live in `packages/compact`, in `*.property.test.ts` files next to the code, and use fast-check. They are Property 1 and Property 2 below. Every other property is **optional** (Requirement 23.8): each task that writes one is marked optional in `tasks.md`, and the build does not depend on it. The properties of the Sentinel_Adapter (Properties 17 and 18) are also gated: their tasks stay closed until the user states that the engine session is done (Requirement 24.4).

### Required properties

### Property 1: Round trip of every carried field, both sizes, all origins

*For any* valid `ZoneResult`, *for any* size (`"long"` or `"short"`) and *for any* origin (`live`, `recorded`, `simulation`), if `encodeLine` returns a line, then `decodeLine` of that line returns `LineFields` that equal every field the line carries, at the stated rounding: two decimals for the probability, the dark share and the interval bounds, minute resolution for times. The fields a line carries follow the final grammar:

- the origin and the provisional flag, from the Format_Tag, in both sizes;
- the kind, as `KIND=` in the long line when `kind` is not null, and as the Kind_Code in the short line only when the level is `confirmed` and `kind` is not null; otherwise `kind` decodes as null;
- `recovering` true exactly when `EASING` is present, and false otherwise, in both sizes;
- `since` and the block count in the long line only (null in a short line);
- the no-witness mark in place of the dark share and the interval, and the unbounded lower bound as its own token;
- a field removed by a drop (interval, then `EASING`, then dark share in the short line) decodes as absent, and every field that remains decodes to its value.

**Validates: Requirements 7.2, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 3.1, 3.2, 3.3, 3.4, 3.7, 6.5, 7.7, 23.1**

### Property 2: Every encoded line fits its limit in UTF-8 bytes

*For any* valid `ZoneResult`, *for any* size and *for any* origin, every line `encodeLine` returns is at most `longLineMaxBytes` UTF-8 bytes for `"long"` and at most `shortLineMaxBytes` UTF-8 bytes for `"short"`, measured with `TextEncoder`. The generator includes the longest zone `XX-999`, both marks, every Kind_Code, a recovering open episode, an unbounded lower bound, a bounded interval and the no-witness case, so that the drop path is exercised.

**Validates: Requirements 1.2, 1.3, 3.5, 23.1**

### Optional properties

Each property below is optional. None is needed to meet Requirement 23.1.

### Property 3: Alphabet and excluded characters (optional)

*For any* valid `ZoneResult`, size and origin, if `encodeLine` returns a line, that line is built only from bytes 0x20–0x7E with no line break, and, for `"short"`, contains none of `shortExcludedCharacters`.

**Validates: Requirements 1.4, 1.5**

### Property 4: Required fields alone determine success or a reason (optional)

*For any* valid `ZoneResult` and size where the required fields (Format_Tag, zone, time, level, Kind_Code where it applies, and probability) alone would exceed the byte limit, `encodeLine` returns `line_too_long`; otherwise it returns a line that satisfies Property 2 after dropping optional fields in the stated order.

**Validates: Requirements 1.6**

### Property 5: No forbidden content appears in an encoded line (optional)

*For any* valid `ZoneResult` whose `sourceId`, `creditLines`, `kindLabel` or `zone` has been replaced with a call-sign-shaped or device-id-shaped string, no such string appears as a substring of any line `encodeLine` returns, and *for any* `ZoneResult` whose `zone` does not match the zone grammar, `encodeLine` returns `invalid_zone` and no line.

**Validates: Requirements 5.2, 5.3**

### Property 6: The Encoder is total and deterministic (optional)

*For any* input to `encodeLine`, including non-finite numbers or numbers outside their unit range, `encodeLine` returns either a line or a reason and never throws; *for any* valid `ZoneResult`, size and options given twice, `encodeLine` returns the same line both times.

**Validates: Requirements 6.1, 6.3, 6.4**

### Property 7: Hindsight results are refused (optional)

*For any* `ZoneResult` with `hindsight` true, `encodeLine` returns the reason `hindsight_not_encoded` for both sizes.

**Validates: Requirements 6.2**

### Property 8: The short line keeps its kind and drops in the stated order (optional)

*For any* valid `ZoneResult` whose level is `confirmed` and whose `kind` is not null, every short line `encodeLine` returns contains the Kind_Code of that kind directly after the level. *For any* valid `ZoneResult`, the fields a short line loses, compared with the full short line, form a prefix of the sequence interval, `EASING`, dark share, and the line has lost no field of that sequence while it already fits `shortLineMaxBytes`.

**Validates: Requirements 3.3, 3.5, 3.6**

### Property 9: Printing fields and decoding them is the identity (optional)

*For any* `LineFields` value (including ones not derived from encoding a `ZoneResult`), `decodeLine(printLine(fields))` equals `fields`.

**Validates: Requirements 7.3**

### Property 10: The Decoder is total (optional)

*For any* string, including ones with bytes outside 0x20–0x7E, empty strings, and strings longer than any real line, `decodeLine` returns either `LineFields` or a reason and never throws.

**Validates: Requirements 7.1, 7.5**

### Property 11: `answerQuery` is total and every reply satisfies the size rule for its kind (optional)

*For any* string, including the empty string, strings with control characters, and strings longer than 10,000 characters, and *for any* `Lookup`, `answerQuery` returns an array of strings and never throws, and every string in that array is at most the byte limit of the reply it is (`longLineMaxBytes` for `HELP`, `OPEN`, `CREDITS`, not-understood and no-answer lines; the limit of the stated size for a zone or `SHORT` reply).

**Validates: Requirements 8.9, 8.11**

### Property 12: `OPEN` lists as many zones as fit and reports the rest as a count (optional)

*For any* set of zone codes reported as open by a `Lookup`, `answerQuery("OPEN", lookup)` returns one line that lists a prefix of those zones (in the order the `Lookup` returns them) such that adding the next zone would exceed `longLineMaxBytes`, followed by a trailing count of the zones left out, or the full list with no count when it fits whole.

**Validates: Requirements 8.4**

### Property 13: The rate limiter never exceeds its configured bounds (optional)

*For any* sequence of `(sender, time)` pairs applied to a `RateLimiter` with fixed settings and a fake clock, at no point does a single sender accumulate more than `perSenderMaxReplies` counted replies within any `perSenderWindowSeconds` window, at no point does the total count of replies (including rate-limit lines) exceed `stationMaxReplies` within any `stationWindowSeconds` window, and every `null` sender is counted in the same shared bucket regardless of how many distinct `null` queries occur.

**Validates: Requirements 13.2, 13.3, 13.4, 13.7**

### Property 14: Debounce requires a run of consecutive differing reads before reporting a change (optional)

*For any* sequence of readings and any `debounceReads` setting, the `DebounceTracker` reports a change only immediately after at least `debounceReads` consecutive readings that differ from the last known reading, and a sequence that returns to the last known reading before reaching that run length reports no change.

**Validates: Requirements 15.7**

### Property 15: The same readings and clock produce the same reports (optional)

*For any* sequence of debounced readings and timestamps given twice through fake `Power_Reader` and clock implementations, the `Node_Program` produces two identical sequences of `SentinelReport`s.

**Validates: Requirements 16.8**

### Property 16: The Report_Queue stays bounded and drains oldest-first with original times (optional)

*For any* sequence of enqueue operations on a `Report_Queue` with a fixed `queueMaxReports`, the queue never holds more than `queueMaxReports` entries, an overflow drops the oldest `Beat_Report` if one exists and otherwise the oldest `Change_Report`, and draining the queue delivers entries in the order they were enqueued (oldest first) with each entry's original `t` unchanged.

**Validates: Requirements 17.5, 17.6, 17.7**

### Property 17: Grouping, deduplication and `wasCharging` derivation (optional, gated)

Gated and deferred: the task stays closed until the user states that the engine session is done (Requirements 19.8, 24.4).

*For any* sequence of parsed sentinel report bodies, the Sentinel_Adapter counts two reports with the same `(id, t)` once, derives `wasCharging` of a non-first report for a given `id` from the `charging` value of the immediately preceding report with that `id` (sorted by `t`), and produces no `BatteryReport` for the first report of any `id`.

**Validates: Requirements 18.1, 18.2, 18.6**

### Property 18: The Sentinel_Adapter is total and its skip accounting is consistent (optional, gated)

Gated and deferred, as Property 17.

*For any* input, including malformed JSON and individually malformed report bodies, the Sentinel_Adapter returns a result and never throws, and `SkipReport.read` equals `SkipReport.kept` plus `SkipReport.skipped`.

**Validates: Requirements 18.4, 18.5, 18.9**

### Reflection on redundancy

The two report-line properties and the report-line round trip are removed with the report line itself (Requirement 10, OI-11). The old size-and-alphabet property is split: the byte bound becomes required Property 2, and the alphabet and excluded-character part stays as optional Property 3. Property 4 stays separate from Property 2 because the required-fields-too-long case is a thin slice of the input space. Properties 4 to 7 each test a distinct failure mode (overflow, forbidden content, totality, hindsight) with no overlap. The field-presence rules of Requirements 2 and 3 are folded into Property 1, since a presence rule that failed would make the round trip fail. Property 8 is new and separate from Property 1 because it checks which fields the Encoder keeps and in what order it drops them, which the round trip does not see when a dropped field simply decodes as absent. Property 11 folds the size rule for `answerQuery` in, since it is Property 2 applied to the delegate calls.

## Error Handling

- **`encodeLine` / `decodeLine` / `answerQuery`** never throw (Requirements 6.1, 7.1, 8.9). Every failure path returns a closed-set reason value; TypeScript's discriminated unions make the `ok: false` branch exhaustive-checkable at every call site, so a new reason added later is a compile error at every place that switches on it.
- **The Gateway** never lets a single bad input line stop the loop: `answerQuery` already can't throw, and the Gateway itself catches any unexpected error from a `Source_Client` call and converts it to the unreachable-line path (Requirement 14.1) rather than crashing the process. A malformed CLI invocation (missing or conflicting source options) is the one place the Gateway exits non-zero (code 2) with a message on stderr, before entering the read loop (Requirement 12.6).
- **The Node_Program** separates "could not read power" (→ `"unknown"`, one stderr diagnostic line, no report made, Requirement 15.5) from "could not deliver a report" (→ queued or dropped per status code, Requirement 17.3/17.4) from "could not read the queue file" (→ start empty, one stderr diagnostic line, Requirement 17.8). None of these three causes the process to exit; only a CLI configuration error (wrong number of power sources, Requirement 15.6; invalid `--zone`, Requirement 16.5) exits with code 2.
- **The Sentinel_Adapter** (statement only) follows the existing adapter convention: a batch-level parse failure returns `AdapterError`; a per-report problem is skipped and counted, never thrown, matching every other adapter's `boundaries.test.ts`/`robustness.property.test.ts` pattern.
- **Error values never carry the forbidden content** of Requirement 5: a reason like `invalid_zone` or `field_out_of_range` names the field, not the offending string, so an error path cannot become a second place where a call sign or device id leaks.

## Testing Strategy

Property-based tests (fast-check, already a dev dependency, no new one added). **Exactly two are required** (Requirement 23.1) and both live in `packages/compact`; every other property test is optional, and each task that writes one is marked optional (Requirement 23.8). Each test runs at least 100 iterations and carries a comment naming the design property, per the project convention.

Required:

- `packages/compact/src/line.property.test.ts` — Property 1 (round trip of every carried field, both sizes, all origins) and Property 2 (UTF-8 byte bound for both sizes).

Optional:

- `packages/compact/src/line-extra.property.test.ts` — Properties 3, 4, 5, 6, 7, 8, 9, 10.
- `packages/compact/src/query.property.test.ts` — Properties 11, 12.
- `apps/radio/src/rate-limiter.property.test.ts` — Property 13.
- `apps/node/src/debounce.property.test.ts` — Property 14.
- `apps/node/src/determinism.property.test.ts` — Property 15.
- `apps/node/src/queue.property.test.ts` — Property 16.
- `packages/adapters/src/sentinel/grouping.property.test.ts` and `skip-accounting.property.test.ts` — Properties 17 and 18, optional and gated: written only once the user states that the engine session is done (Requirements 19.8, 24.4).

Tag format, matching the project convention seen in `packages/adapters/src/robustness.property.test.ts`:

```ts
// Feature: field-kit, Property 1: Round trip of every carried field, both sizes, all origins
```

**Unit and example-based tests** (Vitest), covering what Properties intentionally leave out:

- `encodeLine`/`decodeLine` specific reason codes (`unknown_version`, `bad_character`, each named-field reason) with one hand-built malformed line per reason.
- `answerQuery`'s fixed-shape replies: `HELP` text, `CREDITS` output matching a fixed `docs/SOURCES.md` excerpt, the no-answer line, the not-understood line, and case/whitespace normalisation on a handful of representative inputs.
- The worked examples from this document (long lines L1 and L2, short lines S1 to S4, the 76/65/58/52 worst-case series, the 69/62 no-witness series and the 73/65 unbounded series), asserted as exact strings with the byte count of each step (Requirements 3.8, 3.9), so the document and the code cannot silently drift apart.
- `encodeUnreachableLine` / `encodeCachedAnswerLine`: one example per branch (no cached answer, stale cached answer, fresh cached answer).
- Power_Reader: one example per source (`--power-file`, `--power-command`, `--power-stdin`) for its happy path and its failure-to-`"unknown"` path, using the injected `PowerReaderIO` fake.
- Delivery outcome handling: one example each for `>=500`, a network error, `400`–`499`, and a retry resending the same `{id, t}`, against a fake `DeliveryClient`.
- The Rate_Limiter and Report_Queue hand-computed examples given earlier in this document, as literal test cases (Requirement 23.2).
- `packages/compact`'s boundary test (`boundaries.test.ts`, mirroring `packages/adapters/src/boundaries.test.ts`): scans source files for `node:` imports, `fetch`, `Date.now()`, and imports from `apps/`, `scripts/` or `packages/adapters` (Requirement 9.1, 9.4).
- A test asserting `TOKEN_LIST`'s tokens are exactly the set documented in `docs/RADIO.md` (Requirement 4.5) — an exact-match check, not a property, since there is nothing to randomise once the document is generated from the same export.
- A Gateway integration test driving a short, a multi-reply, and an EOF-terminated input sequence through the full CLI against a fake `Source_Client`, checking line-for-line pairing and exit code (Requirement 11.1, 11.4, 11.6).
- `packages/adapters/src/sentinel/contract.test.ts` (deferred, Requirement 18.10): runs the adapter over every file in `fixtures/sentinel/` and asserts a non-throwing, well-shaped result.

**Scope boundaries respected by the test plan**: no test in this feature modifies a test file, fixture or adapter folder belonging to an existing witness (Requirement 19.1); the Sentinel_Adapter's own tests are written only after Requirement 19.8's gate opens; `packages/engine`'s existing test suite is run unchanged as part of the Requirement 20 scoreboard comparison, never edited.
