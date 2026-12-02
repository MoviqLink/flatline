# Requirements Document

## Introduction

The field kit lets people who have no internet ask Flatline about a zone over a text radio link, and lets a small solar-powered computer act as a witness that reports whether mains power is present. It has four parts:

- `packages/compact`: the answer for one zone as one line of printable ASCII (encode, decode, answer a typed query). Pure, like the engine.
- `apps/radio`: the gateway. A command-line program that reads queries as text lines on stdin and writes one reply line per query on stdout. It holds no radio library.
- `apps/node`: the node program. A sentinel with no screen. It reads whether mains power is present, builds sentinel reports, delivers them to a URL, and queues them on disk while the link is down. It delivers to a URL only. It has no radio output.
- The sentinel witness: one adapter folder, fixtures, a contract test and one registry entry in `packages/adapters`, added last.

Two documents are part of the feature: `docs/RADIO.md` (headed "not tested on air") and `docs/NODE.md` (headed "reference design, not built"). `docs/NODE.md` also lists what the node does not do under the heading "Not built".

Build scope. The build tasks write only to the paths listed in Requirement 24. The sentinel witness (Requirements 18, 19 and 20) is gated until the user says the engine session is done.

Scope limits. The Worker, its `/api/*` and its sentinel intake are not built. The gateway and the node therefore code against small interfaces and are tested with fakes. The replay catalogue `catalog/` is empty. Replay bundles come from a later spec, so the gateway tests use a hand-made bundle that passes `validateReplayBundle`. `packages/engine` and `packages/adapters` are not edited until the engine session is done, and the first tasks do not need them to change.

Facts verified in the repository and used by this spec:

- `ZoneResult` (`packages/engine/src/types/zone-result.ts`) has `zone`, `bin`, `pOutage` (a Fact with no interval), `level`, `episode { open, openedAt, recovering }`, `kind` (null unless the level is `confirmed`), `kindLabel`, `fusedDarkShare`, `fusedDarkShareInterval` (`lower` may be null, plus `intervalWidened` and `fullRangeNoBetaFit`), `provisional`, `hindsight`, `note` ("No witnesses here" or null), `creditLines`, `supportingBlocks` and `supportingFamilies`. It has no field that says the result came from a replay.
- `Kind` has three values: `electrical`, `internet_disruption`, `undetermined`.
- The engine has `BatteryReport { deviceId, readable, wasCharging, charging }`, `batteryCounts` and `batteryChanged`, and `AttributionInput.batteryChange`. The registry has no battery or sentinel family, and the `Observation` union has no battery kind.
- The late window is `lateWindowBins` = 12 bins (one hour). An older observation is refused with `too_late`.
- `WITNESS_REGISTRY` has seven entries. Its test asserts the exact id set, and `mcp/outage-lab/src/list-tools.test.ts` asserts `toHaveLength(7)`.
- The scoreboard carries `settingsHash` (`c03528e2` at the time of writing) and `generatedAt`.
- The root `package.json` `workspaces` and `tsconfig.json` `references` list neither `packages/compact`, `apps/radio` nor `apps/node`. `vitest.config.ts` already includes `packages/*/src/**` and `apps/*/src/**`.
- `catalog-types` exports `ReplayBundle` (results keyed by Zone, then `String(Bin)`; `kind` is `recorded` or `simulation`) and `validateReplayBundle`.

Binding sources: the steering files `product`, `structure`, `privacy`, `science`, `data-truth`, `design` and `tech`; `docs/SOURCES.md`; the specs `detection-engine`, `witness-adapters`, `field-witnesses` and `observatory-map`.

## Glossary

- **Compact_Package**: the workspace package `packages/compact`.
- **Answer_Line**: one line of printable ASCII (0x20 to 0x7E, no line break) that states the answer for one zone at one bin.
- **Long_Line**: an Answer_Line of at most `longLineMaxBytes` bytes.
- **Short_Line**: an Answer_Line of at most `shortLineMaxBytes` bytes.
- **Line_Settings**: the one module of the Compact_Package that holds `longLineMaxBytes` (default 200), `shortLineMaxBytes` (default 67) and every other fixed number of the package, each with its kind (assumption, derived or measured) and its meaning.
- **Format_Tag**: the first token of an Answer_Line. It names the format and its version.
- **Line_Fields**: the values an Answer_Line carries, as returned by `decodeLine`.
- **Replay_Mark**: the token inside the Format_Tag that says an Answer_Line was built from a replay bundle: `.REC` for a recorded bundle and `.SIM` for a simulation.
- **Kind_Code**: the two-letter field of a Short_Line that states the kind: `EL` for `electrical`, `NW` for `internet_disruption` and `UD` for `undetermined`.
- **Recovery_Token**: the field `EASING` that says the open episode is recovering. It is written in both sizes.
- **Encoder**: the function `encodeLine(result, size, options)`.
- **Decoder**: the function `decodeLine(line)`.
- **Answerer**: the function `answerQuery(text, lookup)`.
- **Lookup**: the interface the Answerer reads. It returns the ZoneResult of a zone, the zones with an open episode, and the credit lines. The Compact_Package defines it and has no implementation.
- **Query_Word**: one of the words the Answerer understands: a zone code, `SHORT`, `HELP`, `OPEN`, `CREDITS`.
- **Gateway**: the program in `apps/radio`.
- **Source_Client**: the interface the Gateway uses to get answers. Two implementations: the API client and the Replay_Source.
- **API_Client**: the Source_Client that calls the JSON API of a Flatline deployment.
- **Replay_Source**: the Source_Client that reads a replay bundle from disk at a given time.
- **Sender_Address**: the optional text before the first tab of a Gateway input line. It names who asked.
- **Rate_Limiter**: the part of the Gateway that holds the per-sender limit and the station limit.
- **Station_Limit**: the maximum number of replies the Gateway writes in one window, over all senders.
- **Node_Program**: the program in `apps/node`.
- **Power_Reader**: the part of the Node_Program that reads whether mains power is present, from a file, a command or stdin.
- **Sentinel_Report**: the object `{ charging, t, id, zone }`: `charging` true when mains power is present, `t` the event time in UTC epoch seconds, `id` a random identifier, `zone` the zone the owner typed.
- **Change_Report**: a Sentinel_Report made when the reading changes. **Beat_Report**: one made at the regular beat with no change.
- **Report_Queue**: the bounded queue of undelivered Sentinel_Reports, stored on disk.
- **Delivery_Client**: the interface the Node_Program uses to send a Sentinel_Report to a URL.
- **Sentinel_Adapter**: the adapter folder `packages/adapters/src/sentinel/`.
- **Sentinel_Family**: the registry family of sentinel reports.
- **Scoreboard_Baseline**: `validation/scoreboard.json` as produced by `npm run validate` before the Sentinel_Adapter is added, without its `generatedAt` field.
- **Open_Issue**: an entry of the section "Open issues and contradictions in the brief" of this document.

## Open issues and contradictions in the brief

Each entry says what was found, where, and what this spec does. "Adopted" means the requirements below already follow the stated resolution; the user can reverse it. "Cannot be made true" means the brief asks for something the repository or physics does not allow, and no requirement pretends otherwise. "Closed (decided)" means the user decided and the requirements follow the decision.

- **OI-1. The short line carries more than the first six fields. This is a deliberate change of the brief.** The brief names six fields for the short line. Decided by the user: the short line also carries the kind (as a Kind_Code, when the level is `confirmed`) and the Recovery_Token (while an episode is open and recovering), so it has up to eight fields plus the marks in the Format_Tag. Worst case, by count: `FL1.SIM.PRV XX-999 20250428T1035Z CONFIRMED EL P1.00 D0.15 I0.11-0.19 EASING` is 76 bytes (68 bytes of fields and 8 spaces). Dropping the interval gives 65 bytes, which fits 67. Dropping the Recovery_Token as well gives 58, and dropping the dark share as well gives 52, the least a confirmed line can be. With the no-witness mark in place of the dark share and the interval, the line with the Recovery_Token is 69 bytes and without it 62. An unbounded lower bound (`IU-0.19`) shortens the full line to 73 and the result after the first drop is again 65. The order of drops is interval, Recovery_Token, dark share; the kind is never dropped. Remaining caveats: (a) Both marks of provenance (replay and provisional) are in the Format_Tag, so a short line from a replay or from a provisional result never looks final. (b) 67 is the limit of one APRS message line (checked at aprs.org/txt/messages.txt). The APRS specification also reserves the characters `|`, `~` and `{` in message text. This is from memory and was not verified in the repository. Adopted: the short alphabet excludes those three characters, a setting. (c) The figure "a little over 200 bytes" for mesh radios has no source in the repository. Both limits are settings, so a wrong figure is one change.
- **OI-2. Kind is null below `confirmed`, and there are three kinds.** The brief says the kind appears "only above level none" and names two kinds. The engine sets `ZoneResult.kind` only at `confirmed` and has `undetermined` as a third value. Decided: both sizes carry the kind whenever it is not null, with three codes, and a `watch` line has no kind. The Kind_Codes are `EL`, `NW` and `UD`. They differ from each other in both letters, differ from the level words, the field labels `P`, `D`, `I` and `B` and the marks `REC`, `SIM` and `PRV`, and none starts with `NO`, the start of `NONE` and `NOWITNESS`. `IN` and `UN` were not chosen because `IN` is the country code of India and would read as a second zone beside the zone field. That `EL`, `NW` and `UD` are not assigned ISO 3166-1 codes is from memory and was not verified; the field has a fixed position, so a decoder does not depend on it.
- **OI-3. "Dark share with its interval when the engine gives one".** `fusedDarkShare` and its interval are always present in `ZoneResult`. The interval `lower` may be null (unbounded), and `intervalWidened` and `fullRangeNoBetaFit` are flags. Adopted: the line carries the dark share always, except when `note` is "No witnesses here", where the share is dropped and the no-witness mark is carried. An unbounded lower bound has its own token. Whether `fusedDarkShare.value` is meaningful with no witnesses is not verified (assumption).
- **OI-4. "Since when" and "recovery"** are available: `episode.openedAt` (null once closed) and `episode.recovering` (true only while open). Adopted: both are carried only while `episode.open` is true.
- **OI-5. Hindsight.** `ZoneResult.hindsight` exists. Science.md says hindsight figures never replace what was published in real time. Adopted: the Encoder refuses a hindsight result with a reason, and the Replay_Source reads only `results`, never `hindsight`.
- **OI-6. Replay mark.** `ZoneResult` has no replay field, and `ReplayBundle.kind` is `recorded` or `simulation`. Adopted: the Encoder takes an `options.origin` argument (`live`, `recorded`, `simulation`) and a non-live origin puts the Replay_Mark in the line. A simulation is marked differently from a recorded event.
- **OI-7. Figures need source, time and certainty (data-truth.md); credit lines go with every witness "wherever its data is shown". Closed (decided).** A credit line is 27 bytes or more, so it cannot be in a 67-byte line. Decided by the user: the `CREDITS` query stays. The line carries the bin time; every figure in an Answer_Line is `inferred` by definition of the format, and `docs/RADIO.md` says so; a `CREDITS` query returns the credit lines of the zone in further reply lines. The brief lists no such query, so it is an addition that the user accepted.
- **OI-8. "The sender's address" versus privacy.md.** The address arrives in the input and is never in a line. Adopted: the Gateway keeps it in memory only while the rate limit needs it, writes it nowhere, never echoes it, and never logs query text. A line without an address shares one anonymous bucket (the brief is silent).
- **OI-9. Call signs.** The line never carries one, which is consistent with privacy.md (its exception is for WSPR receivers). Amateur packet radio normally requires the transmitting station to identify itself, forbids encrypted content, and limits what may be sent and on whose behalf. This varies by country and was not checked. Adopted: the Gateway adds no identification, because it holds no radio. The operator's modem or controller identifies the station. `docs/RADIO.md` says that in plain words. The abbreviations are public and fully listed there. Licence-free bands have duty-cycle limits that were not checked either, which is why the rate limits are settings.
- **OI-10. Node zone versus the line.** The owner types a country or a cell of about 100 km. `Zone` in the engine is a country code or a source's region code, so a cell is not a zone. Adopted: a node zone is a country code, optionally followed by a cell identifier; the Sentinel_Adapter uses the country code only.
- **OI-11. The node's compact radio output. Closed (decided: cut).** The user cut it completely. The node delivers to a URL and keeps the disk queue. It prints no compact radio line, and `packages/compact` has no encoder or decoder for a sentinel report. `docs/NODE.md` lists the cut under the heading "Not built".
- **OI-12. The report body versus `BatteryReport`.** privacy.md allows `charging`, event time, id and zone. `BatteryReport` needs `wasCharging`, which the body does not carry. Adopted: the adapter derives `wasCharging` from the previous report with the same id, so a first report has none and counts for nothing. A browser that cannot read its battery sends "charging" and is indistinguishable from a charging one, which is the intended weight of zero. The Worker will have to keep the last state per id, which tech.md's "one row per time bin and source" does not describe. That is for the Worker spec.
- **OI-13. Late delivery.** Queued reports go out with their original time. The engine refuses an observation more than 12 bins (one hour) late. A report queued during a long outage is delivered as a record but is not counted in real time. The queue promise holds for transport only.
- **OI-14. Sentinel as a heartbeat family does not fit.** science.md lists sentinels among heartbeat witnesses, whose signal is silence. A node on battery keeps reporting, and the signal is the change of `charging`. Adopted: the family is a battery family (attribution), not a heartbeat family. A heartbeat family would need `cadenceFloor.sentinel` in the settings, which changes `settingsHash` and therefore the scoreboard.
- **OI-15. What the engine cannot take unchanged.** The `Observation` union has no battery kind, the registry `kind` union has no battery value, and no engine function that turns observations into `AttributionInput.batteryChange` was found (not verified: the pipeline may live in a file not read). With no reference counts the battery weight is one half on both sides, that is zero evidence. This spec changes none of it and lists the changes in `design.md`.
- **OI-16. Registry entry side effects.** The registry test asserts seven ids, `list-tools.test.ts` asserts `toHaveLength(7)`, the registry test reads credit lines from `docs/SOURCES.md` (a row must be added), `mcp-docs` output in `docs/KIRO.md` lists the registry, and the closed unions `FamilyId`, `BlockId` and `RegistryEntry.id` must widen. `npm run validate` does not import the registry (verified by search of `scripts/validate`).
- **OI-17. Fixtures.** No recorded event has sentinel data. The fixtures are synthetic and are labelled so in a header and in `fixtures/README.md`.
- **OI-18. The engine session is open.** `git status` shows the engine and adapters changed and not committed. A scoreboard comparison is only valid on a tree where the engine is unchanged between the two runs.
- **OI-19. Workspace wiring.** The three new packages must be added to the root `workspaces` and `tsconfig.json` references. This touches shared root files, not the engine or the adapters.

## Requirements

### Requirement 1: Line size and alphabet

**User Story:** As a station operator, I want every answer to fit one radio message, so that a line never has to be split.

#### Acceptance Criteria

1. THE Line_Settings SHALL hold `longLineMaxBytes` with default 200 and `shortLineMaxBytes` with default 67, each with its kind and its meaning, and no other module SHALL state either number.
2. WHEN the Encoder returns a Long_Line, THE Encoder SHALL return a line of at most `longLineMaxBytes` bytes, measured in UTF-8 bytes.
3. WHEN the Encoder returns a Short_Line, THE Encoder SHALL return a line of at most `shortLineMaxBytes` bytes, measured in UTF-8 bytes.
4. THE Encoder SHALL build every Answer_Line from characters in the range 0x20 to 0x7E and no line break.
5. THE Line_Settings SHALL hold `shortExcludedCharacters` with default `|`, `~` and `{`, and THE Encoder SHALL build every Short_Line without those characters.
6. IF a line built for a valid ZoneResult would exceed its limit, THEN THE Encoder SHALL drop optional fields in the order given by Requirement 3 until the line fits, and SHALL return a reason when the required fields alone do not fit.

### Requirement 2: Long line content

**User Story:** As a person with no internet, I want the long line to say what is happening, since when and how sure the observatory is, so that I can decide what to do.

#### Acceptance Criteria

1. THE Encoder SHALL put in a Long_Line the Format_Tag with its version, the zone, the UTC time of the bin, the level, the probability of an outage, the dark share with its interval, and the count of independent blocks that support the result.
2. WHERE `ZoneResult.kind` is not null, THE Encoder SHALL put in the Long_Line the kind as one of three codes for `electrical`, `internet_disruption` and `undetermined`.
3. WHILE `ZoneResult.episode.open` is true, THE Encoder SHALL put in the Long_Line the UTC time at which the episode opened, and WHILE `episode.recovering` is also true, THE Encoder SHALL put the Recovery_Token in the Long_Line.
4. WHERE `ZoneResult.provisional` is true, THE Encoder SHALL put the provisional flag in the Format_Tag of the line.
5. WHERE `ZoneResult.note` is "No witnesses here", THE Encoder SHALL put the no-witness mark in the Long_Line and SHALL omit the dark share and its interval.
6. WHERE `fusedDarkShareInterval.lower` is null, THE Encoder SHALL write the lower bound as the unbounded token defined in `docs/RADIO.md`.
7. WHEN the level is `none` or `watch`, THE Encoder SHALL omit the kind.
8. THE Encoder SHALL write the probability and the dark share bounds as decimals with two digits after the point, and the times in UTC with minute resolution.

### Requirement 3: Short line content

**User Story:** As a packet radio user, I want a 67-byte line that keeps the six most important fields and, when they apply, the kind and the recovery state, so that the answer fits the classic packet message and never hides what kind of outage it is.

#### Acceptance Criteria

1. THE Encoder SHALL put in a Short_Line the Format_Tag with its version, the zone, the UTC time of the bin, the level, the probability of an outage, and the dark share with its interval.
2. THE Encoder SHALL put the Replay_Mark and the provisional flag in the Format_Tag of a Short_Line when they apply, so that the six fields and the two marks are in every Short_Line.
3. WHEN the level is `confirmed` and `ZoneResult.kind` is not null, THE Encoder SHALL put the Kind_Code of that kind in the Short_Line directly after the level.
4. WHILE `ZoneResult.episode.open` and `episode.recovering` are both true, THE Encoder SHALL put the Recovery_Token in the Short_Line as its last field.
5. IF a Short_Line with every field that applies exceeds `shortLineMaxBytes`, THEN THE Encoder SHALL drop fields in this order only as far as needed to fit: the interval, then the Recovery_Token, then the dark share.
6. THE Encoder SHALL keep in every Short_Line the Format_Tag, zone, time, level, probability, the Kind_Code where Criterion 3 applies, and the no-witness mark where Criterion 7 applies.
7. IF `ZoneResult.note` is "No witnesses here", THEN THE Encoder SHALL write the no-witness mark in place of the dark share and the interval.
8. THE Compact_Package SHALL test with an example ZoneResult of longest zone code `XX-999`, both marks, level `confirmed`, a Kind_Code, a recovering episode and a bounded interval that the line before any drop is 76 bytes, after dropping the interval 65 bytes, after dropping the Recovery_Token as well 58 bytes and after dropping the dark share as well 52 bytes, and that the line the Encoder returns is the 65-byte line.
9. THE Compact_Package SHALL test with an example ZoneResult of the same shape and the no-witness mark that the Encoder returns a 62-byte line without the Recovery_Token.

### Requirement 4: Readability and the abbreviation list

**User Story:** As an operator reading a line aloud on a voice channel, I want every field to be recognisable by its label, so that a person who has never seen the format can read it.

#### Acceptance Criteria

1. THE Encoder SHALL separate fields with one space and SHALL start each field after the Format_Tag, zone and time with a label that names the field.
2. THE Encoder SHALL write a level as a whole word.
3. THE Encoder SHALL use the words "power outage" and "blackout", or a code that stands for them, only when the kind is `electrical`.
4. THE Compact_Package SHALL export the list of every token, label and code the Encoder can write, and `docs/RADIO.md` SHALL list each of them with its meaning.
5. WHEN the test suite runs, THE Compact_Package SHALL fail a test if a token of the exported list is missing from `docs/RADIO.md` or if `docs/RADIO.md` lists a token that the list lacks.
6. THE exported token list SHALL hold the Replay_Marks `.REC` and `.SIM`, the provisional mark `.PRV`, the Kind_Codes `EL`, `NW` and `UD`, and the Recovery_Token `EASING` in one table, and THE Compact_Package SHALL fail a test if two tokens of the table are equal, or if a Kind_Code or the Recovery_Token starts with `REC`, `SIM` or `PRV`.

### Requirement 5: Content the line never carries

**User Story:** As a maintainer, I want the line to be unable to carry a customer count, a return time, a device id or a call sign, so that the product and privacy rules hold on the radio link.

#### Acceptance Criteria

1. THE Encoder SHALL write only the fields of Requirements 2 and 3, from a closed grammar, and SHALL read no `sourceId`, `creditLines` or `magnitude` field of the ZoneResult.
2. IF the zone of a ZoneResult does not match an ISO 3166-1 alpha-2 code or a country code, a hyphen and one to three upper-case letters or digits, THEN THE Encoder SHALL return the reason `invalid_zone` and no line.
3. THE Compact_Package SHALL test with an example ZoneResult whose `sourceId`, `creditLines` and `kindLabel` hold call-sign-shaped and device-id-shaped strings that no such string appears in any line, and the Compact_Package MAY add a property test of the same statement with generated ZoneResults.
4. THE Encoder SHALL write no number of customers, no time at which power will return and no estimate of one.

### Requirement 6: Encoder as a total function

**User Story:** As a gateway developer, I want the Encoder to say why it cannot encode, so that the gateway never crashes on a bad result.

#### Acceptance Criteria

1. THE Encoder SHALL return a result that is either a line or a reason from a closed set, and SHALL throw no exception for any input.
2. IF `ZoneResult.hindsight` is true, THEN THE Encoder SHALL return the reason `hindsight_not_encoded`.
3. IF a number of the ZoneResult is not finite or lies outside its unit range, THEN THE Encoder SHALL return the reason `invalid_number`.
4. WHEN the same ZoneResult, size and options are given twice, THE Encoder SHALL return the same line.
5. WHEN `options.origin` is `recorded` or `simulation`, THE Encoder SHALL put the Replay_Mark in the line, with a different mark for each origin, in both sizes.

### Requirement 7: Decoder and round trip

**User Story:** As a developer, I want to read a line back into fields, so that tests and clients can check what was sent.

#### Acceptance Criteria

1. THE Decoder SHALL accept any string and SHALL return either the Line_Fields or a reason from a closed set, and SHALL throw no exception.
2. FOR ALL valid ZoneResults, sizes and origins, decoding an encoded line SHALL give the same Line_Fields as the fields of the ZoneResult at the stated rounding (round-trip property).
3. THE Compact_Package SHALL export a function that prints Line_Fields back to a line, and FOR ALL Line_Fields the Decoder applied to the printed line SHALL give the same Line_Fields.
4. IF a line has an unknown version in the Format_Tag, THEN THE Decoder SHALL return the reason `unknown_version`.
5. IF a line holds a character outside 0x20 to 0x7E or a line break, THEN THE Decoder SHALL return the reason `bad_character`.
6. IF a field is missing, repeated, out of order or out of range, THEN THE Decoder SHALL return a reason that names the field.
7. WHEN a line carries a Kind_Code or the Recovery_Token, THE Decoder SHALL return the kind and the recovering state in the Line_Fields, and WHEN a line carries none, THE Decoder SHALL return no kind and a recovering state of false.

### Requirement 8: Answering a typed query

**User Story:** As a person with a small keypad, I want to type a zone code or a word and get an answer, so that I need no manual.

#### Acceptance Criteria

1. WHEN the text is a zone code, THE Answerer SHALL return the Long_Line of that zone from the Lookup.
2. WHEN the text is a zone code followed by `SHORT`, THE Answerer SHALL return the Short_Line of that zone.
3. WHEN the text is `HELP`, THE Answerer SHALL return one line that lists the Query_Words and fits `longLineMaxBytes`.
4. WHEN the text is `OPEN`, THE Answerer SHALL return one line that lists the zones with an open episode, and WHEN the list does not fit, THE Answerer SHALL list as many zones as fit followed by the count of zones left out.
5. WHEN the text is a zone code followed by `CREDITS`, THE Answerer SHALL return the credit lines of that zone, one line per credit line, each as written in `docs/SOURCES.md`.
6. THE Answerer SHALL ignore letter case, leading and trailing spaces, and repeated spaces between words.
7. IF the text is not understood, THEN THE Answerer SHALL return one line, within `longLineMaxBytes`, that states how to ask.
8. IF the Lookup has no result for a zone, THEN THE Answerer SHALL return one line that says the zone has no answer and SHALL NOT state a level.
9. THE Answerer SHALL return a result for every string, including the empty string, strings with control characters and strings longer than 10,000 characters, and SHALL throw no exception.
10. WHEN the answer is a Short_Line or a Long_Line, THE Answerer SHALL pass the origin that the Lookup reports to the Encoder.
11. THE Answerer SHALL return only text that satisfies Requirement 1 for its size.

### Requirement 9: Purity and package boundaries

**User Story:** As a maintainer, I want the Compact_Package to run unchanged in Node, a Worker and a browser, so that every surface answers with the same code.

#### Acceptance Criteria

1. THE Compact_Package SHALL contain no network call, no file system access, no `Date.now()` call, no `node:` import and no import from `apps/`, `scripts/` or `packages/adapters`.
2. THE Compact_Package SHALL import from `packages/engine` types only, with `import type`, and THE engine SHALL import nothing from the Compact_Package.
3. THE Compact_Package SHALL add no runtime dependency.
4. THE Compact_Package SHALL compile under TypeScript `strict` and SHALL have a boundary test that scans its source files for the forbidden imports and calls.
5. THE root `package.json` workspaces and the root `tsconfig.json` references SHALL list the Compact_Package.

### Requirement 10: Sentinel report type

**User Story:** As a developer, I want one definition of the sentinel report, so that the node and the adapter cannot disagree about its fields.

#### Acceptance Criteria

1. THE Compact_Package SHALL define the `SentinelReport` type once, with exactly the fields `charging`, `t`, `id` and `zone`.
2. THE Node_Program and the Sentinel_Adapter SHALL import the `SentinelReport` type from the Compact_Package.

### Requirement 11: Gateway input and output

**User Story:** As a station operator, I want to connect any radio program with a pipe, so that the gateway needs no radio library.

#### Acceptance Criteria

1. WHEN the Gateway reads one line on stdin, THE Gateway SHALL write exactly one line on stdout for that input line, in the same order.
2. WHERE an input line contains a tab, THE Gateway SHALL take the text before the first tab as the Sender_Address and the text after it as the query.
3. THE Gateway SHALL pass the query to the Answerer and SHALL write the reply without the Sender_Address.
4. WHEN the Answerer returns several lines, THE Gateway SHALL write them as consecutive lines and SHALL count them against the limits of Requirement 13.
5. IF an input line is longer than `maxInputBytes` (a setting), THEN THE Gateway SHALL answer with the not-understood line and SHALL NOT pass the text on.
6. WHEN stdin ends, THE Gateway SHALL finish its pending replies and exit with code 0.
7. THE Gateway SHALL import no radio, serial or modem library and SHALL add no third-party runtime dependency.

### Requirement 12: Gateway sources

**User Story:** As a station operator, I want answers from a live deployment or from a recorded replay, so that I can serve real queries and also demonstrate and test.

#### Acceptance Criteria

1. THE Gateway SHALL read answers through the Source_Client interface and SHALL not depend on which implementation it holds.
2. WHERE the option `--api <url>` is given, THE Gateway SHALL use the API_Client, which reads the JSON API of the deployment at that URL and passes the ZoneResult through `Lookup`.
3. WHERE the options `--replay <file>` and `--at <time>` are given, THE Gateway SHALL use the Replay_Source, which validates the bundle with `validateReplayBundle` and answers from the latest bin at or before the given time.
4. THE Replay_Source SHALL answer with the origin of the bundle (`recorded` or `simulation`) so that the line carries the Replay_Mark.
5. IF the given time is before the first bin of the bundle, THEN THE Replay_Source SHALL answer that the zone has no answer at that time.
6. IF both `--api` and `--replay` are given, or neither, THEN THE Gateway SHALL exit with code 2 and one line on stderr that states how to start it.
7. THE Compact_Package SHALL define the `Lookup` interface and the Gateway SHALL define the Source_Client interface in one file, and the tests of the API_Client SHALL use a fake that implements the transport.
8. THE Gateway SHALL transmit nothing of its own: THE Gateway SHALL write to stdout only in reply to an input line, and WHEN no input line arrives, THE Gateway SHALL write nothing.

### Requirement 13: Rate limits

**User Story:** As a station operator, I want a limit per sender and one for the whole station, so that shared air time and legal limits are respected.

#### Acceptance Criteria

1. THE Gateway SHALL hold `perSenderMaxReplies`, `perSenderWindowSeconds`, `stationMaxReplies` and `stationWindowSeconds` as settings with stated defaults and meanings.
2. WHEN a sender has received `perSenderMaxReplies` reply lines inside `perSenderWindowSeconds`, THE Gateway SHALL answer that sender's next query with one rate-limit line of at most `shortLineMaxBytes` bytes that states the seconds to wait.
3. WHEN the Station_Limit is reached, THE Gateway SHALL write an empty line for each further input line and SHALL write no text, so that the pipe stays in step and the radio sends nothing.
4. WHEN the Gateway counts a reply, THE Gateway SHALL count the rate-limit line against the Station_Limit.
5. THE Rate_Limiter SHALL read time from a clock passed as an argument, and its tests SHALL use a fake clock.
6. THE Rate_Limiter SHALL hold Sender_Addresses in memory only, SHALL discard an address when its window has passed, and SHALL write no address to disk, stdout, stderr or a log.
7. WHERE an input line has no Sender_Address, THE Rate_Limiter SHALL count it in one shared anonymous bucket.
8. THE Gateway SHALL persist no query text.

### Requirement 14: Source unreachable

**User Story:** As a person asking, I want to be told when the gateway cannot reach its source, so that silence is not mistaken for a quiet zone.

#### Acceptance Criteria

1. IF the Source_Client cannot reach its source, THEN THE Gateway SHALL answer with one line that says the source is unreachable and states the age of the last answer it holds, in minutes.
2. IF the Gateway holds no earlier answer, THEN THE Gateway SHALL say so in that line.
3. THE Gateway SHALL NOT state a level, a probability or a dark share in a line that reports an unreachable source.
4. WHERE the last answer is older than `maxCachedAnswerSeconds` (a setting), THE Gateway SHALL NOT repeat it and SHALL give only its age.
5. WHEN the Gateway repeats a cached answer, THE Gateway SHALL put the age before the answer so that the answer is read as old.
6. THE Compact_Package SHALL provide the unreachable line as a pure function and SHALL keep it within `shortLineMaxBytes`.

### Requirement 15: Reading mains power

**User Story:** As a node owner, I want the node to read whether mains power is present from the source my hardware offers, so that I need no particular board.

#### Acceptance Criteria

1. WHERE `--power-file <path>` is given, THE Power_Reader SHALL read the file and SHALL take the content `1` as mains present and `0` as mains absent, after trimming white space.
2. WHERE `--power-command <command>` is given, THE Power_Reader SHALL run the command and SHALL take exit code 0 as mains present and exit code 1 as mains absent.
3. WHERE `--power-stdin` is given, THE Power_Reader SHALL read lines `1` and `0` from stdin, one reading per line.
4. IF a file cannot be read, a command cannot be started or exits with any other code, or a line is neither `1` nor `0`, THEN THE Power_Reader SHALL return the reading `unknown` and SHALL NOT return mains absent.
5. WHEN the reading is `unknown`, THE Node_Program SHALL make no Sentinel_Report and SHALL write one diagnostic line to stderr.
6. THE Node_Program SHALL accept exactly one power source and SHALL exit with code 2 when none or more than one is given.
7. WHEN a reading differs from the previous known reading, THE Node_Program SHALL require the new reading on `debounceReads` consecutive reads (a setting) before it makes a Change_Report.
8. THE Power_Reader SHALL read the clock and the filesystem through arguments, and its tests SHALL use fakes.

### Requirement 16: Sentinel reports and their privacy

**User Story:** As a node owner, I want the node to report only what privacy.md allows, so that the report cannot identify my home.

#### Acceptance Criteria

1. WHEN a Change_Report is due, THE Node_Program SHALL make a Sentinel_Report whose `t` is the time of the first of the confirming reads.
2. WHILE no change occurs, THE Node_Program SHALL make a Beat_Report every `beatSeconds` (a setting) with a default stated in `docs/NODE.md`.
3. THE Sentinel_Report SHALL hold exactly the fields `charging`, `t`, `id` and `zone`, and no other field.
4. THE Node_Program SHALL create the `id` at random on first start, keep it in a local file, and use it for every later report.
5. THE Node_Program SHALL take `zone` from the option `--zone` and SHALL accept only a country code, optionally followed by a cell identifier of about 100 km, and SHALL refuse an address or coordinates with exit code 2.
6. THE Node_Program SHALL write no IP address, coordinates or device name to its queue, its id file or its output.
7. THE Node_Program SHALL express `t` in UTC epoch seconds.
8. WHEN the same readings and the same clock are given twice, THE Node_Program SHALL make the same reports.

### Requirement 17: Delivery and the offline queue

**User Story:** As a node owner, I want reports that cannot be delivered to wait and go out when the link returns, so that the record of an outage is complete.

#### Acceptance Criteria

1. WHERE the option `--deliver <url>` is given, THE Node_Program SHALL send each Sentinel_Report to that URL through the Delivery_Client as a JSON body of type `SentinelReport`, and the tests SHALL use a fake Delivery_Client.
2. IF the option `--deliver` is not given, THEN THE Node_Program SHALL exit with code 2 and one line on stderr that states how to start it, so that the Delivery_Client and the Report_Queue are the only outputs of a Sentinel_Report.
3. IF delivery fails because the link is down or the server answers with a status of 500 or more, THEN THE Node_Program SHALL keep the report in the Report_Queue.
4. IF the server answers with a status from 400 to 499, THEN THE Node_Program SHALL drop the report and count it as rejected.
5. WHEN the link returns, THE Node_Program SHALL send the queued reports oldest first, each with its original `t`.
6. THE Report_Queue SHALL hold at most `queueMaxReports` reports (a setting) and SHALL be kept on disk, so that a restart keeps it.
7. WHEN the Report_Queue is full, THE Node_Program SHALL drop the oldest Beat_Report first, and the oldest Change_Report only when no Beat_Report is queued.
8. IF the queue file is unreadable or damaged, THEN THE Node_Program SHALL start with an empty queue and write one diagnostic line to stderr.
9. WHEN a delivery is retried, THE Node_Program SHALL wait `retryBackoffSeconds` (a setting) between attempts.
10. THE Node_Program SHALL send the same report with the same `id` and `t` on a retry, so that a receiver can remove duplicates.

### Requirement 18: Sentinel adapter

**User Story:** As an engine developer, I want sentinel reports turned into the engine's battery report shape, so that a sentinel is a witness like any other.

#### Acceptance Criteria

1. THE Sentinel_Adapter SHALL turn the parsed bodies of Sentinel_Reports and their context into an Adapter_Result that holds, per zone and per id, the sequence of reports sorted by `t`, and the engine's `BatteryReport` for each change.
2. THE Sentinel_Adapter SHALL derive `wasCharging` of a report from the `charging` value of the previous report with the same `id`, and a report with no previous report SHALL produce no `BatteryReport`.
3. THE Sentinel_Adapter SHALL take the zone as the country code of the report zone and SHALL ignore a cell identifier.
4. IF a body does not parse as JSON, THEN THE Sentinel_Adapter SHALL return an Adapter_Error with code `malformed`, and IF the body parses with a different shape, THEN THE Sentinel_Adapter SHALL return an Adapter_Error with code `unexpected_shape`.
5. IF a single report has a missing or wrongly typed field, an unknown extra field, a negative or non-integer `t`, or an invalid zone, THEN THE Sentinel_Adapter SHALL skip that report and count it in the Skip_Report under a named reason, with `read = kept + skipped`.
6. THE Sentinel_Adapter SHALL count two reports with the same `id` and `t` once.
7. THE Sentinel_Adapter SHALL contain no network call, no file system access and no `Date.now()` call, and SHALL return the same result for the same input.
8. THE Sentinel_Adapter SHALL return no `id` in any output field that is meant for display, and SHALL treat the `id` as a counting key only.
9. THE Sentinel_Adapter SHALL return a result for every input and SHALL throw no exception.
10. THE Sentinel_Adapter SHALL have fixtures under `fixtures/sentinel/` that are synthetic, labelled as synthetic in a header and in `fixtures/README.md`, and a contract test that runs the adapter on every file there.

### Requirement 19: Registry entry and change boundary

**User Story:** As a maintainer, I want the sentinel witness added by the structure rule, so that nothing validated moves.

#### Acceptance Criteria

1. THE feature SHALL add the Sentinel_Adapter folder, its fixtures, its contract test and one Registry_Entry, and SHALL change no adapter folder, test or fixture of another witness.
2. THE Registry_Entry SHALL declare the Sentinel_Family with `feedsAttribution` true, and its own Block, and SHALL carry a credit line written in a new row of `docs/SOURCES.md` before the entry is added.
3. THE Sentinel_Family SHALL be declared with `detects` false unless the engine owner decides otherwise in writing, and THE feature SHALL NOT declare a `cadenceFloor` for it.
4. THE feature SHALL limit changes to shared files in `packages/adapters` to: widening the closed unions `FamilyId`, `BlockId` and `RegistryEntry.id`, adding a battery value to `RegistryEntry.kind` if the design requires it, widening the witness type parameter of `AdapterResult`, extending the parser table of `robustness.property.test.ts`, adding exports to `index.ts`, and the registry test.
5. THE feature SHALL change the set of ids asserted in `witness-registry.test.ts` and the count asserted in `mcp/outage-lab/src/list-tools.test.ts` from seven to eight, SHALL regenerate the `mcp-docs` section of `docs/KIRO.md`, and SHALL name each of these changes in the final report.
6. IF a change to `packages/engine`, `reference/`, `.kiro/steering/` or the settings file is needed, THEN THE implementer SHALL stop, change nothing there and report the file and the reason.
7. THE design document SHALL list the exact engine changes that a sentinel family would need to affect detection or attribution, as stated in Open Issues OI-14 and OI-15.
8. THE feature SHALL make no change to `packages/engine` and no change to `packages/adapters` before the user states that the engine session is done.

### Requirement 20: Scoreboard unchanged

**User Story:** As a reviewer, I want proof that adding the sentinel witness changed no validated figure, so that the scoreboard stays a claim that data backs.

#### Acceptance Criteria

1. BEFORE the first change to `packages/adapters`, THE implementer SHALL run `npm run validate` on a tree whose engine is unchanged and SHALL record the Scoreboard_Baseline.
2. AFTER the last change, THE implementer SHALL run `npm run validate` again and SHALL compare `validation/scoreboard.json` with the Scoreboard_Baseline, ignoring `generatedAt`.
3. IF the two differ in any other field, including `settingsHash`, THEN THE implementer SHALL revert the change that caused it or report the difference, and SHALL NOT edit `validation/` by hand.
4. THE comparison SHALL be a script or a test that prints the differing fields, and SHALL pass only when none differ.

### Requirement 21: docs/RADIO.md

**User Story:** As a station operator, I want a document that explains the line and the wiring, so that I can set up a gateway and read a line aloud.

#### Acceptance Criteria

1. THE file `docs/RADIO.md` SHALL begin, below its title, with a heading in plain words that states that the gateway and the lines are not tested on air.
2. THE file SHALL list the format of the Long_Line and the Short_Line field by field, with one worked example each, produced from the Compact_Package and not typed by hand.
3. THE file SHALL list every token, label and code of the exported token list with its meaning.
4. THE file SHALL list the Query_Words and their replies.
5. THE file SHALL explain how to pipe the Gateway to the serial text interface of a mesh radio and to a packet modem program, with generic commands and no brand or model.
6. THE file SHALL state that the line carries no call sign, that the operator's equipment is responsible for station identification and that local rules for amateur and licence-free bands apply and were not checked by Flatline.
7. THE file SHALL state that every figure in a line is `inferred`, that the line carries the time of the bin as its observation time, and how to get the credit lines with `CREDITS`.
8. THE file SHALL state that the Gateway only answers and never transmits on its own, and what the rate-limit settings are.
9. THE file SHALL state the limits `longLineMaxBytes` and `shortLineMaxBytes` as read from the Line_Settings, with the source of each figure.

### Requirement 22: docs/NODE.md

**User Story:** As a person who wants to build a node, I want a reference design with a power budget, so that I can judge the size of battery and panel.

#### Acceptance Criteria

1. THE file `docs/NODE.md` SHALL begin, below its title, with a heading in plain words that states "reference design, not built".
2. THE file SHALL describe the node in generic terms: a small single-board computer, a network link, a battery, a solar panel, a charge controller and a mains sensor, with no brand and no model number.
3. THE file SHALL give a power budget in which every number is either a Node_Program setting with a stated default or arithmetic from assumptions written beside it.
4. THE file SHALL state no measured claim and SHALL state no field-test result.
5. THE file SHALL explain the three power sources of Requirement 15, the zone option, the id file, the queue and the beat.
6. THE file SHALL state what the node reports, with the privacy rules of `privacy.md` in plain words.
7. THE file SHALL state the assumptions that were not verified, including the existence of a power-supply status file on a given board.
8. THE file SHALL list the node's compact report line and the node's radio output under a heading "Not built", and SHALL say there that the user cut both and that the node delivers to a URL and keeps a disk queue only.

### Requirement 23: Tests, settings and working rules

**User Story:** As a maintainer, I want the new code to follow the repository conventions, so that it stays testable and reviewable.

#### Acceptance Criteria

1. THE feature SHALL write exactly two required property tests, both in `packages/compact` in `*.property.test.ts` files next to the code and using fast-check: (a) for any valid ZoneResult, both sizes and every origin, decoding the encoded line gives back every field the line carries, at the stated rounding; (b) for any valid ZoneResult, every line the Encoder returns is at most its limit in UTF-8 bytes, for both sizes.
2. THE feature SHALL write a hand-computed example for the Rate_Limiter and for the Report_Queue.
3. THE feature SHALL write every fixed number of the three new parts in a settings module of that part, with its kind and meaning, and SHALL state `docs` defaults from those modules.
4. THE feature SHALL add no new runtime dependency, and SHALL use the Node 24 platform for `fetch`, file access, `util.parseArgs` and line reading.
5. THE feature SHALL write all code, comments, docs, commits and UI text in English.
6. THE feature SHALL commit no secret, name, e-mail, token or local path.
7. THE feature SHALL contain no brand name, model number or logo of any radio, board or product.
8. THE other property tests named in `design.md` SHALL be optional, and each task that writes one SHALL be marked optional.

### Requirement 24: Build scope and gates

**User Story:** As the owner of the repository, I want the build limited to named paths, so that the engine session and the validated files stay untouched.

#### Acceptance Criteria

1. WHILE the build tasks 1 to 18 of `tasks.md` run, THE implementer SHALL write only to `packages/compact`, `apps/radio`, `apps/node`, `docs/RADIO.md`, `docs/NODE.md`, the folder `.kiro/specs/field-kit`, and the lines of the root `package.json` and the root `tsconfig.json` that register the three workspaces.
2. WHILE the build tasks 1 to 18 run, THE implementer SHALL change nothing in `packages/engine`, `packages/adapters`, `packages/catalog-types`, `apps/web`, `scripts/`, `reference/`, `validation/`, `catalog/` or the settings file.
3. IF a task needs a write outside the paths of Criterion 1, THEN THE implementer SHALL stop, change nothing there and report the file and the reason.
4. WHILE the user has not stated that the engine session is done, THE implementer SHALL leave the tasks for Requirements 18, 19 and 20 (the Sentinel_Adapter and the scoreboard comparison) closed and unstarted.
5. THE implementer SHALL make no commit.
