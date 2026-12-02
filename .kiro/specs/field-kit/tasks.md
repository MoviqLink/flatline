# Implementation Plan: Field Kit

## Overview

TypeScript (strict, ES modules, Node 24, npm workspaces). The design uses TypeScript, so no language question is needed.

Order of work, fixed by the user: `packages/compact`, then `apps/radio`, then `apps/node`, then `docs/RADIO.md` and `docs/NODE.md`, then the gate (task 19) and the sentinel adapter in `packages/adapters` (task 20). Tasks 19 and 20 stay closed and unstarted until the user states that the engine session is done (Requirement 24.4).

The sentinel report line and the node radio output were cut (OI-11). No task writes an encoder or decoder for a report line, a `--radio-line` option or any node radio output. Task number 5 (the old report-line task) is removed and its number is left unused so that every other number stays as it was.

Working rules for every task:

- Tasks 1 to 18 write only within the Requirement 24.1 paths: `packages/compact`, `apps/radio`, `apps/node`, `docs/RADIO.md`, `docs/NODE.md`, `.kiro/specs/field-kit`, and the lines of the root `package.json` (`workspaces`) and root `tsconfig.json` (`references`) that register the three workspaces. They change nothing in `packages/engine`, `packages/adapters`, `packages/catalog-types`, `apps/web`, `scripts/`, `reference/`, `validation/`, `catalog/` or the settings file (Requirement 24.2). A task that needs a write elsewhere stops, changes nothing there and reports the file and the reason (Requirement 24.3).
- Tasks 1 to 18 never commit (Requirement 24.5). Nothing is committed by any task of this plan; committing is left to the user.
- They import engine types with `import type` only (Requirements 9.2, 19.8).
- Every source and test file is at most 150 lines. A file that would be longer is split into modules before it is written, and each file is written in pieces of at most 150 lines (create with the first piece, then append the next).
- No new runtime dependency. Use Node 24 built-ins (`fetch`, `node:fs`, `node:readline`, `util.parseArgs`, `crypto.randomUUID`). fast-check and Vitest are already dev dependencies.
- Every fixed number lives in the settings module of its part, with its kind and meaning (Requirement 23.3).
- All code, comments, docs and test names are in English. No brand, model, name, e-mail, token or local path (Requirements 23.5 to 23.7).
- Exactly two property tests are required and are not marked optional: Property 1 (round trip of every carried field, both sizes, all origins) and Property 2 (UTF-8 byte bound, both sizes), both in `packages/compact` (Requirement 23.1). Every other property test and every generic unit test is optional (`*`) (Requirement 23.8).
- Each property test sits next to the code it tests, runs at least 100 runs, and carries the comment `// Feature: field-kit, Property N: <title>`.
- Hand-computed examples (Rate_Limiter, Report_Queue, worked line examples), boundary tests, the token-table test, the doc-sync tests, the contract test and the scoreboard comparison are required because a requirement names them.
- The design's `line.property.test.ts` is split into two files to respect the 150-line limit.

## Tasks

- [x] 1. Workspace wiring and package scaffolds
  - [ ] 1.1 Wire the three packages into the root
    - Add `packages/compact`, `apps/radio` and `apps/node` to the root `package.json` `workspaces`.
    - Add the three matching `{ "path": ... }` entries to the root `tsconfig.json` `references`.
    - Touch no other line of either file. Leave `vitest.config.ts` alone: it already includes `packages/*/src/**` and `apps/*/src/**`. Confirm that by reading it.
    - _Requirements: 9.5, 23.4, 24.1_

  - [ ] 1.2 Create the three package scaffolds
    - For each package create `package.json` (private, ES module, no `dependencies`, workspace dev links only), `tsconfig.json` (strict, composite, extending the repository base, `references` to `packages/engine` for compact and to `packages/compact` for the apps) and `src/index.ts` with an empty export.
    - `apps/radio` and `apps/node` get an entry file name, a `start` script and a `docs` script (used by tasks 17 and 18), and no other script.
    - Link the workspaces with `npm install --no-package-lock`. `package-lock.json` is outside the Requirement 24.1 paths: do not write it, and report in the task notes that the lockfile needs a workspace-link update by the user.
    - _Requirements: 9.3, 11.7, 23.4, 24.1, 24.3_

  - [ ] 1.3 Verify the scaffolds and the change boundary
    - Run `tsc -b` on the three packages and `npm test`; both must pass with the scaffolds.
    - Run `git status --short` and confirm that nothing outside the Requirement 24.1 paths changed, in particular nothing in `packages/engine`, `packages/adapters`, `packages/catalog-types`, `apps/web`, `scripts/`, `reference/`, `validation/` or `catalog/`. Record the output in the task notes. Make no commit.
    - _Requirements: 19.8, 9.2, 24.1, 24.2, 24.5_

- [x] 2. Compact package: settings, shared types and token list
  - [ ] 2.1 Write `packages/compact/src/settings.ts` (Line_Settings)
    - Export `LINE_SETTINGS` with `longLineMaxBytes` (200), `shortLineMaxBytes` (67), `shortExcludedCharacters` (`|`, `~`, `{`) and `formatVersion` (1), each with `value`, `kind` (`assumption`, `derived` or `measured`) and `meaning`, as in design.md.
    - Add no entry that no module uses.
    - _Requirements: 1.1, 1.5, 23.3_

  - [ ] 2.2 Write the shared type modules
    - `sentinel-report.ts`: the one definition of `SentinelReport { charging, t, id, zone }`. It has no line format.
    - `lookup.ts`: the `Lookup` interface and the `Origin` type (`live`, `recorded`, `simulation`).
    - `fields.ts`: `LineFields` (with `kind`, `recovering`, `since`, `supportingBlocks`, `intervalLower` null for the unbounded token), `DecodeReason`, `DecodeResult`, `EncodeReason`, `EncodeResult`, `EncodeOptions`.
    - Use `import type` from the engine for `ZoneResult`, `Kind` and `Level`. Check how `packages/adapters` imports engine types and copy that specifier style.
    - _Requirements: 10.1, 12.7, 9.2_

  - [ ] 2.3 Write `tokens.ts`
    - One object literal that holds every token, label and code: `FL`, `.REC`, `.SIM`, `.PRV`, `NONE`, `WATCH`, `CONFIRMED`, `KIND=ELECTRICAL`, `KIND=INTERNET`, `KIND=UNDETERMINED`, the Kind_Codes `EL`, `NW`, `UD`, `P`, `D`, `NOWITNESS`, `I`, `IU-`, `B`, `SINCE=`, the Recovery_Token `EASING`, and the fixed reply tokens `UNREACHABLE`, `WAIT`, `AGE=`, `NOCACHE`.
    - Export `TOKEN_LIST` (token, label, meaning) and `QUERY_WORDS` derived from that literal. The encoder, the decoder and the doc generator read it; nothing restates a token.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.6, 8.3_

  - [ ] 2.4 Write the token-table test
    - No two tokens of `TOKEN_LIST` are equal. No Kind_Code and not `EASING` starts with `REC`, `SIM` or `PRV`. Every entry has a non-empty meaning and every `LINE_SETTINGS` entry has a kind and a meaning.
    - The words "power outage" and "blackout" occur in no token except those for kind `electrical`.
    - _Requirements: 1.1, 4.3, 4.4, 4.6_

- [x] 3. Compact package: building, printing and encoding Answer_Lines
  - [ ] 3.1 Write the generators in `packages/compact/src/test-support/arbitraries.ts`
    - fast-check arbitraries for a valid `ZoneResult` (all levels, kinds, episode states including open and recovering, provisional, hindsight false, `note` null or "No witnesses here", `lower` null or number, the longest zone shape `XX-999`), for an invalid-number variant, for call-sign-shaped and device-id-shaped strings, for `LineFields`, for each `Origin` and for each size.
    - Split into several files of at most 150 lines if needed.
    - _Requirements: 3.5, 5.3, 7.2, 23.1_

  - [ ] 3.2 Write `build-fields.ts` and `print-line.ts`
    - `buildFields(result, options)` turns a `ZoneResult` into `LineFields`: kind only when not null (long line) and, in the short line, only when the level is `confirmed`; `since` and `recovering` only while `episode.open`; no-witness in place of dark share and interval; `intervalLower` null for the unbounded token; two-decimal rounding; minute resolution.
    - `printLine(fields, size)` is the only function that turns fields into tokens. Format_Tag `FL<v>[.REC|.SIM][.PRV]`, then the fields in the order of the final grammar in design.md. Long: kind word, `P`, dark share or `NOWITNESS`, interval, `B<n>`, `SINCE=`, `EASING`. Short: Kind_Code directly after the level, `P`, dark share or `NOWITNESS`, interval, `EASING` last, with no `B<n>` and no `SINCE=`.
    - Drop optional fields only as far as needed to fit. Long order: `EASING`, `SINCE=`, `B<n>`, interval, dark share or `NOWITNESS`. Short order: interval, then `EASING`, then dark share. Never drop the Format_Tag, zone, time, level, kind (the Kind_Code in the short line), probability or `NOWITNESS` in the short line.
    - Read no `sourceId`, `creditLines`, `magnitude` or `kindLabel`.
    - _Requirements: 1.6, 2.1 to 2.8, 3.1 to 3.7, 4.1, 4.2, 5.1, 5.4, 7.3_

  - [ ] 3.3 Write `encode-line.ts`
    - `encodeLine(result, size, options)` returns `{ ok: true, line }` or `{ ok: false, reason }` with the closed set `hindsight_not_encoded`, `invalid_number`, `invalid_zone`, `line_too_long`. Never throws.
    - Validate the zone against the grammar (two upper-case letters, or a country code, a hyphen and one to three upper-case letters or digits), validate every number is finite and in its unit range, refuse hindsight, check the byte limit and the short alphabet from `LINE_SETTINGS`, and return `line_too_long` when the required fields alone do not fit.
    - _Requirements: 1.2 to 1.6, 5.2, 6.1 to 6.5_

  - [ ] 3.4 Write the worked-example test `encode-examples.test.ts`
    - Assert as exact strings and byte counts the worked examples of design.md: long lines L1 (94 bytes) and L2 (recorded, recovering, 105 bytes), the worst long line (116 bytes), short lines S1 (57), S2 (68 before the interval drop, 57 after), S3 (watch, no kind, 50) and S4 (no witnesses, 42).
    - Assert the worst-case short series for zone `XX-999`, both marks, `confirmed`, `EL`, recovering, bounded interval: 76 bytes before any drop, 65 after dropping the interval, 58 after dropping `EASING` as well, 52 after dropping the dark share as well, and that the Encoder returns the 65-byte line. Assert the no-witness line with `EASING` is 69 bytes, that the Encoder returns the 62-byte line without it, and that `NOWITNESS` stays. Assert the unbounded case: 73 bytes full (`IU-0.19`), 65 after the first drop.
    - Assert one provisional line, and one recorded and one simulation line with their different marks, in both sizes.
    - _Requirements: 2.2 to 2.7, 3.2 to 3.9, 6.5_

  - [ ] 3.5 Write property test for the round trip of every carried field
    - **Property 1: Round trip of every carried field, both sizes, all origins**
    - File: `packages/compact/src/line-round-trip.property.test.ts`. Required; not optional.
    - For any valid ZoneResult, both sizes and every origin, `decodeLine(encodeLine(...))` gives every field the line carries at the stated rounding, including kind (kind word or Kind_Code), `recovering`, `since` and the block count in the long line only, the no-witness mark, the unbounded lower bound, and a dropped field decoding as absent.
    - **Validates: Requirements 7.2, 2.1 to 2.8, 3.1 to 3.4, 3.7, 6.5, 7.7, 23.1**

  - [ ] 3.6 Write property test for the UTF-8 byte bound
    - **Property 2: Every encoded line fits its limit in UTF-8 bytes**
    - File: `packages/compact/src/line-bytes.property.test.ts`. Required; not optional.
    - Measure with `TextEncoder`. The generator covers `XX-999`, both marks, every Kind_Code, a recovering open episode, an unbounded lower bound, a bounded interval and the no-witness case, so that the drop path runs, for both sizes.
    - **Validates: Requirements 1.2, 1.3, 3.5, 23.1**

  - [ ]* 3.7 Write property test for alphabet and excluded characters
    - **Property 3: Alphabet and excluded characters**
    - **Validates: Requirements 1.4, 1.5**

  - [ ]* 3.8 Write property test for the required-fields boundary
    - **Property 4: Required fields alone determine success or a reason**
    - **Validates: Requirements 1.6**

  - [ ]* 3.9 Write property test for forbidden content
    - **Property 5: No forbidden content appears in an encoded line**
    - Replace `sourceId`, `creditLines`, `kindLabel` and `zone` with call-sign-shaped and device-id-shaped strings; assert `invalid_zone` for bad zones and absence in every line otherwise.
    - **Validates: Requirements 5.2, 5.3**

  - [ ]* 3.10 Write property test for totality and determinism
    - **Property 6: The Encoder is total and deterministic**
    - **Validates: Requirements 6.1, 6.3, 6.4**

  - [ ]* 3.11 Write property test for hindsight refusal
    - **Property 7: Hindsight results are refused**
    - **Validates: Requirements 6.2**

  - [ ]* 3.12 Write property test for the short line kind and drop order
    - **Property 8: The short line keeps its kind and drops in the stated order**
    - A confirmed result with a kind always has the Kind_Code after the level; the fields lost form a prefix of interval, `EASING`, dark share, and none is lost while the line already fits.
    - **Validates: Requirements 3.3, 3.5, 3.6**

- [x] 4. Compact package: the decoder
  - [ ] 4.1 Write `decode-line.ts`
    - `decodeLine(line)` reads both the long and the short form with one parser and returns `LineFields` or a reason from the closed set (`unknown_version`, `bad_character`, `missing_field`, `repeated_field`, `field_out_of_order`, `field_out_of_range`) with the field name where one applies. Never throws, never reads past a bad byte. Reasons name the field, not the offending text.
    - `kind-word` and `kind-code` give the same `kind`; a line with no kind gives null, and a line without `EASING` gives `recovering` false.
    - Reads tokens from `tokens.ts` only.
    - _Requirements: 7.1, 7.4, 7.5, 7.6, 7.7_

  - [ ] 4.2 Write `decode-reasons.test.ts`
    - One hand-built malformed line per reason: unknown version, byte outside 0x20 to 0x7E, line break, missing field, repeated field, out-of-order field, out-of-range number.
    - Add a short line with a Kind_Code and `EASING` that decodes to the kind and `recovering` true, and one without either.
    - _Requirements: 7.4, 7.5, 7.6, 7.7_

  - [ ]* 4.3 Write property test for print then decode
    - **Property 9: Printing fields and decoding them is the identity**
    - **Validates: Requirements 7.3**

  - [ ]* 4.4 Write property test for decoder totality
    - **Property 10: The Decoder is total**
    - **Validates: Requirements 7.1, 7.5**

- [x] 6. Compact package: answering a typed query
  - [ ] 6.1 Write `normalise.ts`, `query.ts` and the `Lookup` test double
    - `normalise` trims, collapses spaces, upper-cases, and rejects control characters and text longer than the query bound before parsing.
    - `answerQuery(text, lookup)` handles `<ZONE>`, `<ZONE> SHORT`, `<ZONE> CREDITS`, `HELP`, `OPEN`, the not-understood line and the no-answer line. It passes the `Lookup` origin to `encodeLine`, never states a level for a missing zone, lists as many `OPEN` zones as fit followed by the count left out (`+<n>`), and bounds every credit line at `longLineMaxBytes`. If `encodeLine` returns a reason, answer with a line that states no figure. Never throws.
    - `HELP` lists the query words from `QUERY_WORDS` within `longLineMaxBytes`.
    - Put the in-memory `Lookup` double in `test-support/`.
    - _Requirements: 8.1 to 8.11, 1.2, 1.3_

  - [ ] 6.2 Write `query-examples.test.ts`
    - Fixed replies: `HELP`, `CREDITS` copied from a fixed `docs/SOURCES.md` excerpt held in the test, the no-answer line, the not-understood line, and case and space normalisation on representative inputs. A recorded origin gives a line with the replay mark.
    - _Requirements: 8.1, 8.2, 8.3, 8.5, 8.6, 8.7, 8.8, 8.10_

  - [ ]* 6.3 Write property test for query totality and size
    - **Property 11: answerQuery is total and every reply satisfies the size rule for its kind**
    - Include strings over 10,000 characters and strings with control characters.
    - **Validates: Requirements 8.9, 8.11**

  - [ ]* 6.4 Write property test for the `OPEN` list
    - **Property 12: OPEN lists as many zones as fit and reports the rest as a count**
    - **Validates: Requirements 8.4**

- [x] 7. Compact package: unreachable lines, public surface and purity
  - [ ] 7.1 Write `unreachable.ts` and its tests
    - `encodeUnreachableLine(ageMinutes | null)` returns `FL1 UNREACHABLE AGE=<n>M` or `FL1 UNREACHABLE NOCACHE`, never a level, `P` or `D` token, within `shortLineMaxBytes`.
    - `encodeCachedAnswerLine(line, ageMinutes)` only prefixes `AGE=<n>M ` to the given line.
    - `encodeWaitLine(seconds)` returns `FL1 WAIT <n>S` within `shortLineMaxBytes`, for the gateway's rate-limit reply.
    - Write one example test per branch (no cache, age only, cached answer with age first, wait line) and assert no level token in any unreachable line.
    - _Requirements: 14.1, 14.2, 14.3, 14.5, 14.6_

  - [ ] 7.2 Write the public surface `packages/compact/src/index.ts`
    - Export `encodeLine`, `decodeLine`, `printLine`, `answerQuery`, `encodeUnreachableLine`, `encodeCachedAnswerLine`, `encodeWaitLine`, `LINE_SETTINGS`, `TOKEN_LIST`, `QUERY_WORDS` and the public types, including `SentinelReport`, `Lookup` and `Origin`.
    - Export nothing that encodes or decodes a sentinel report.
    - _Requirements: 4.4, 7.3, 10.1, 10.2, 12.7_

  - [ ] 7.3 Write `boundaries.test.ts` for the package
    - Mirror `packages/adapters/src/boundaries.test.ts`. Scan every source file of `packages/compact/src` (excluding test files) for `node:` imports, `fetch`, `Date.now()`, imports from `apps/`, `scripts/` and `packages/adapters`, and any non-`import type` import from the engine.
    - Assert `packages/compact/package.json` has no `dependencies`, and that the two byte-limit numbers appear as literals only in `settings.ts`.
    - Assert the engine package imports nothing from `packages/compact`, and that no file of the package defines a sentinel report line.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 1.1_

- [x] 8. Checkpoint - compact package
  - Ensure all tests pass, ask the user if questions arise.
  - Run `tsc -b` and `npm test`. Run `git status --short` and confirm nothing outside the Requirement 24.1 paths changed and that nothing was committed.

- [x] 9. Radio gateway: settings and rate limiter
  - [ ] 9.1 Write `apps/radio/src/settings.ts`
    - `RADIO_SETTINGS` with `maxInputBytes` (512), `perSenderMaxReplies` (20), `perSenderWindowSeconds` (600), `stationMaxReplies` (120), `stationWindowSeconds` (600), `maxCachedAnswerSeconds` (3600), each with kind and meaning.
    - _Requirements: 11.5, 13.1, 14.4, 23.3_

  - [ ] 9.2 Write `rate-limiter.ts`
    - `RateLimiter(settings, clock)` with `checkAndCount(sender | null)` returning `ok`, `sender_limited` (with the seconds to wait) or `station_limited`. Sliding windows of timestamps in an in-memory `Map`, trimmed on each check, empty buckets discarded, one shared anonymous bucket for `null`.
    - Write nothing to disk, stdout, stderr or a log. The clock is an argument.
    - The rate-limit line `FL1 WAIT <n>S` comes from `encodeWaitLine` in `packages/compact` (task 7.1), within `shortLineMaxBytes`.
    - _Requirements: 13.2, 13.3, 13.4, 13.5, 13.6, 13.7_

  - [ ] 9.3 Write the hand-computed example test `rate-limiter.test.ts`
    - Literal case of design.md: `perSenderMaxReplies = 2`, window 600, replies at t = 0 and 100 are `ok`, t = 200 is `sender_limited` with 400 seconds, t = 601 is `ok` again.
    - Add a station-limit case, a `null`-sender shared bucket case, and a case that a discarded bucket leaves no entry.
    - _Requirements: 13.2, 13.3, 13.5, 13.6, 13.7, 23.2_

  - [ ]* 9.4 Write property test for rate limiter bounds
    - **Property 13: The rate limiter never exceeds its configured bounds**
    - **Validates: Requirements 13.2, 13.3, 13.4, 13.7**

- [x] 10. Radio gateway: source clients
  - [ ] 10.1 Write `source-client.ts`
    - The `SourceClient` interface (`lookupFor`, `unreachable`) and the transport type used by the API client. One file, as in design.md.
    - _Requirements: 12.1, 12.7_

  - [ ] 10.2 Write `replay-source.ts` and the hand-made bundle
    - `ReplaySource(bundle, at)` validates with `validateReplayBundle` at construction, reads `bundle.results` only (never `hindsight`), picks the latest bin at or before `at()`, reports `origin: bundle.kind`, and returns no result when `at()` is before the first bin.
    - Put a small hand-made bundle in `test-support/` that passes `validateReplayBundle`. `catalog/` is empty and is not read.
    - _Requirements: 12.3, 12.4, 12.5_

  - [ ] 10.3 Write `api-client.ts`
    - `ApiClient(url, transport)` calls the deployment's JSON API through the injected transport (default: built-in `fetch`), builds a `Lookup` with `origin: "live"`, supplies `openZones` and the credit lines as written in the result, and reports `unreachable` on a network error or a status of 500 or more.
    - A thrown error from the transport becomes the unreachable state, never an exception.
    - _Requirements: 12.1, 12.2, 12.7, 14.1_

  - [ ]* 10.4 Write unit tests for both sources
    - Replay: latest bin at or before the time, time before first bin, origin `recorded` and `simulation`, a bundle with hindsight data never used, an invalid bundle refused at construction.
    - API client with a fake transport: result passed through, unreachable on error and on 503.
    - _Requirements: 12.2, 12.3, 12.4, 12.5, 12.7_

- [x] 11. Radio gateway: reply logic, loop and command line
  - [ ] 11.1 Write `gateway-reply.ts`
    - Pure decision function: given the answer lines, the source state, the cached answer with its age, `maxCachedAnswerSeconds` and the rate-limiter verdict, return the lines to write. Unreachable with no cache or a cache older than the maximum gives `encodeUnreachableLine`; unreachable with a fresh cache gives `encodeCachedAnswerLine`; `station_limited` gives one empty line; `sender_limited` gives the wait line. Every line written is counted against the limits.
    - A thrown error from a source becomes the unreachable path.
    - _Requirements: 11.4, 13.2, 13.3, 13.4, 14.1, 14.2, 14.3, 14.4, 14.5_

  - [ ] 11.2 Write `gateway.ts`
    - The loop over stdin lines (`node:readline`): split at the first tab into sender and query, answer lines longer than `maxInputBytes` with the not-understood line without parsing, write exactly one reply block per input line in order, never write the sender, never log query text, drain and exit 0 at EOF, write nothing when no line arrives.
    - Input and output are passed as streams so tests drive them without a process.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 12.8, 13.6, 13.8_

  - [ ] 11.3 Write `main.ts`
    - `util.parseArgs` with `--api <url>` and `--replay <file> --at <time>`. Both or neither exits with code 2 and one stderr line naming the two valid invocations. Read the bundle file here, and build the clock here.
    - No radio, serial or modem import.
    - _Requirements: 11.7, 12.2, 12.3, 12.6, 23.4_

  - [ ]* 11.4 Write the gateway integration test
    - Drive a single-line, a multi-reply (`CREDITS`) and an EOF-terminated sequence through `gateway.ts` with a fake `SourceClient`; check line-for-line pairing, order, no sender in the output, exit code 0.
    - Cover the over-length line, the station-limit empty line, and no input giving no output.
    - _Requirements: 11.1, 11.3, 11.4, 11.5, 11.6, 12.8, 13.3_

  - [ ]* 11.5 Write unit tests for the reply decisions and the command line
    - One example per branch of `gateway-reply.ts`: no cache, stale cache, fresh cache, rate-limit line within `shortLineMaxBytes`, rate-limit line counted against the station limit.
    - Argument checks: both, neither, and each valid form.
    - _Requirements: 12.6, 13.2, 13.4, 14.1 to 14.5_

  - [ ] 11.6 Write `apps/radio/src/boundaries.test.ts`
    - Scan the app for radio, serial and modem imports, for any write of query text or sender to disk, and check `package.json` for new runtime dependencies.
    - _Requirements: 11.7, 13.6, 13.8_

- [x] 12. Checkpoint - radio gateway
  - Ensure all tests pass, ask the user if questions arise.
  - Run `git status --short` and confirm nothing outside the Requirement 24.1 paths changed and that nothing was committed.

- [x] 13. Node program: settings, power reader and debounce
  - [ ] 13.1 Write `apps/node/src/settings.ts`
    - `NODE_SETTINGS` with `beatSeconds` (600), `debounceReads` (3), `queueMaxReports` (200), `retryBackoffSeconds` (30), each with kind and meaning.
    - _Requirements: 15.7, 16.2, 17.6, 17.9, 23.3_

  - [ ] 13.2 Write `power-reader.ts`
    - `PowerSource` union for the three options, `PowerReaderIO` (read file, run command, read line), and `readPower(source, io)` returning `present`, `absent` or `unknown`. Trim white space; `1` is present, `0` is absent; any unreadable file, command that cannot start or exits outside 0 and 1, or other line is `unknown`, never `absent`.
    - A source-count check helper that rejects none or more than one source.
    - _Requirements: 15.1 to 15.4, 15.6, 15.8_

  - [ ] 13.3 Write `debounce.ts`
    - `DebounceTracker` keeps the last known reading (never `unknown`) and the run of identical candidate readings, and reports a change only after `debounceReads` consecutive readings that differ from the last known one. It also returns the time of the first confirming read.
    - An `unknown` reading resets nothing and reports nothing.
    - _Requirements: 15.5, 15.7, 16.1_

  - [ ]* 13.4 Write unit tests for the power reader
    - One happy path and one failure-to-`unknown` path per source, using a fake `PowerReaderIO`, and the none-or-several-sources rejection.
    - _Requirements: 15.1 to 15.4, 15.6, 15.8_

  - [ ]* 13.5 Write property test for debounce
    - **Property 14: Debounce requires a run of consecutive differing reads before reporting a change**
    - **Validates: Requirements 15.7**

- [x] 14. Node program: reports, zone, id and the reporting loop
  - [ ] 14.1 Write `zone.ts` and `id-file.ts`
    - `parseZone(text)` accepts a country code optionally followed by a cell identifier of about 100 km, with its own small grammar in `apps/node`, and refuses anything shaped like an address or coordinates. It shares no grammar with any line format.
    - `loadOrCreateId(io)` reads the id file or creates an id with `crypto.randomUUID()` and writes it, through an injected file interface. The id file holds the id and nothing else.
    - _Requirements: 16.4, 16.5, 16.6_

  - [ ] 14.2 Write `program.ts`
    - A pure step function: given the previous state, a reading, the clock value, the id and the zone, return the next state and zero or more `SentinelReport` values. A Change_Report has `t` of the first confirming read; a Beat_Report is made every `beatSeconds` while the known reading is unchanged. A report holds exactly `charging`, `t`, `id`, `zone`. An `unknown` reading makes no report and returns one stderr diagnostic line to the caller.
    - Import `SentinelReport` from `packages/compact`.
    - _Requirements: 15.5, 16.1, 16.2, 16.3, 16.7, 16.8_

  - [ ]* 14.3 Write unit tests for zone, id and program
    - Zone: accept `ES` and `ES-<cell>`, refuse an address, coordinates and lower case garbage with a reason that does not echo the text.
    - Id: created once, reused after a restart. Program: exact key set of a report, `t` equals the first confirming read, `unknown` gives no report and one diagnostic.
    - _Requirements: 15.5, 16.1, 16.3, 16.4, 16.5, 16.7_

  - [ ]* 14.4 Write property test for determinism
    - **Property 15: The same readings and clock produce the same reports**
    - **Validates: Requirements 16.8**

- [x] 15. Node program: queue, delivery, runner and command line
  - [ ] 15.1 Write `queue.ts`
    - `ReportQueue` over an injected file interface. NDJSON on disk, one `{kind, report}` per line, at most `queueMaxReports`, drop the oldest beat first and the oldest change only when no beat is queued, drain oldest first, rewrite through a temporary file then rename, keep the original `t`.
    - A damaged or unreadable file starts an empty in-memory queue with one stderr diagnostic and leaves the file untouched until the next successful write.
    - _Requirements: 17.5, 17.6, 17.7, 17.8, 17.10_

  - [ ] 15.2 Write the hand-computed queue example `queue.test.ts`
    - Literal cases of design.md with `queueMaxReports = 3`: `[beat@100, change@200, beat@300]` plus `beat@400`, then `beat@500`, then `change@600`, with the exact queue after each step; and a case where every entry is a change and the oldest change is dropped.
    - Add a damaged-file case and a restart case that keeps the queue.
    - _Requirements: 17.6, 17.7, 17.8, 23.2_

  - [ ] 15.3 Write `delivery.ts`
    - The `DeliveryClient` interface and the `fetch` implementation (JSON body of type `SentinelReport`, no other field). A pure outcome function maps a status or network error to `delivered`, `keep` (network error or 500 and above) or `drop` (400 to 499).
    - _Requirements: 17.1, 17.3, 17.4_

  - [ ] 15.4 Write `runner.ts`
    - Connect the program step, the queue and the delivery client. Send each report through the delivery client and queue it on `keep`; drop and count it on `drop`. With the link back, drain oldest first with the original `t`, and resend the same `id` and `t` on a retry, waiting `retryBackoffSeconds` between attempts through an injected sleep.
    - The delivery client and the queue are the only outputs of a report. The runner has no radio output and no line encoder.
    - Count rejected reports in memory and write the count to stderr at exit.
    - _Requirements: 17.1 to 17.5, 17.9, 17.10_

  - [ ] 15.5 Write `main.ts`
    - `util.parseArgs` for `--power-file`, `--power-command`, `--power-stdin`, `--zone`, `--deliver`, `--id-file`, `--queue-file`. Wrong power-source count, invalid zone or a missing `--deliver` exits with code 2 and one stderr line that states how to start it. Build the real IO here (`node:fs`, `node:child_process`, `node:readline`, `fetch`, the clock).
    - Nothing but the four report fields goes to the queue, the id file or the output.
    - _Requirements: 15.6, 16.4, 16.5, 16.6, 17.2, 23.4_

  - [ ]* 15.6 Write unit tests for delivery outcomes
    - Against a fake `DeliveryClient`: status 500 and a network error keep the report, 400 to 499 drop and count it, a retry resends the same `{id, t}`, the backoff is waited.
    - Add an argument check that a missing `--deliver` exits with code 2.
    - _Requirements: 17.1 to 17.5, 17.9, 17.10_

  - [ ]* 15.7 Write property test for the queue
    - **Property 16: The Report_Queue stays bounded and drains oldest-first with original times**
    - **Validates: Requirements 17.5, 17.6, 17.7**

  - [ ]* 15.8 Write the privacy test for the node
    - Run the runner with fakes and assert that the queue file, the id file and every output hold none of: an IP-address pattern, coordinate patterns, a device name, or any key other than `charging`, `t`, `id`, `zone`.
    - _Requirements: 16.3, 16.6_

- [x] 16. Checkpoint - node program
  - Ensure all tests pass, ask the user if questions arise.
  - Run `git status --short` and confirm nothing outside the Requirement 24.1 paths changed and that nothing was committed.

- [x] 17. docs/RADIO.md
  - [ ] 17.1 Write the generator `apps/radio/src/build-radio-doc.ts`
    - Place it in `apps/radio`, not in `scripts/`, because `scripts/` is outside the Requirement 24.1 paths. Run it through the `docs` script of `apps/radio/package.json`, not a root script.
    - Generate, from `packages/compact` and `apps/radio` settings, the sections that carry numbers or tokens: the field-by-field format of the long and short line with one worked example each (produced by `encodeLine`), the token table (from `TOKEN_LIST`, including the Replay_Marks, `.PRV`, the Kind_Codes and `EASING`), the query word table (from `QUERY_WORDS`), and the limits and rate-limit settings with their kind and source.
    - Write each section between marker comments, with a header naming the script and its inputs.
    - _Requirements: 21.2, 21.3, 21.4, 21.8, 21.9, 4.4, 24.1_

  - [ ] 17.2 Write `docs/RADIO.md`
    - Title, then a plain heading stating that the gateway and the lines are not tested on air. Generated sections from 17.1. Prose for: piping the gateway to the serial text interface of a mesh radio and to a packet modem program with generic commands and no brand or model; the line carries no call sign and the operator's equipment is responsible for station identification; local rules for amateur and licence-free bands apply and were not checked; every figure is `inferred` and the line carries the bin time as its observation time; how to get credit lines with `CREDITS`; the gateway only answers and never transmits on its own; the short line carries the Kind_Code when confirmed and `EASING` when recovering, and its drop order is interval, `EASING`, dark share, never the kind.
    - _Requirements: 21.1 to 21.9_

  - [ ] 17.3 Write `apps/radio/src/docs-sync.test.ts`
    - Fail if a token of `TOKEN_LIST` is missing from `docs/RADIO.md` or the document lists a token the list lacks; fail if the not-tested-on-air heading is missing; fail if the generated sections differ from a fresh run of the generator; fail on any brand-like word from a list kept in the test.
    - _Requirements: 4.5, 21.1, 21.3, 23.7_

- [x] 18. docs/NODE.md
  - [ ] 18.1 Write the generator `apps/node/src/build-node-doc.ts`
    - Place it in `apps/node`, not in `scripts/` (outside the Requirement 24.1 paths), and run it through the `docs` script of `apps/node/package.json`.
    - Read `NODE_SETTINGS`; write the settings table and the power-budget section between marker comments, with a header naming the script and its inputs. Every budget number is either a setting with its default or arithmetic from an assumption written beside it. There is no line length in the budget, because the node has no radio line.
    - _Requirements: 22.3, 22.5, 23.3, 24.1_

  - [ ] 18.2 Write `docs/NODE.md`
    - Title, then a plain heading "reference design, not built". Generic description (small single-board computer, network link, battery, solar panel, charge controller, mains sensor; no brand or model). The three power sources, the zone option, the id file, the queue and the beat. What the node reports and the privacy rules in plain words. Unverified assumptions, including whether a power-supply status file exists on a given board. No measured claim and no field-test result.
    - Add a heading "Not built" that lists two items: the node's compact report line and the node's radio output. Say there that the user cut both, that the node delivers to a URL and keeps a disk queue only, and that `packages/compact` has no encoder or decoder for a sentinel report.
    - _Requirements: 22.1 to 22.8_

  - [ ] 18.3 Write `apps/node/src/docs-sync.test.ts`
    - Fail if the heading is missing, if the "Not built" heading or either of its two items is missing, if any default in the document differs from `NODE_SETTINGS`, if the generated sections differ from a fresh run, or if the document holds a word that claims a measurement or field test, or a brand-like word from a list kept in the test.
    - _Requirements: 22.1, 22.3, 22.4, 22.7, 22.8_

- [ ] 19. Gate: sentinel work waits for the engine session
  - **This task and task 20 are closed and unstarted.** Do not start either until the user states in writing that the engine session is done. Tasks 1 to 18 never depend on them. If the statement has not been given, stop here and ask with `user_input`; do not infer it from `git status`.
  - [ ] 19.1 Obtain the user's statement and confirm the tree
    - Ask the user to confirm that the engine session is done. Record the answer in the task notes.
    - Run `git status --short` and `git diff --stat packages/engine`; record the output. If the engine tree has uncommitted changes, ask the user whether the baseline may be taken on it, because a comparison is only valid when the engine does not change between the two runs.
    - _Requirements: 19.8, 20.1, 24.4_

  - [ ] 19.2 Write `scripts/compare-scoreboard.ts` and its test
    - Take two scoreboard-shaped JSON files, remove `generatedAt` from both, deep-compare, print every differing JSON path (including `settingsHash`), exit non-zero on any difference. Add the root script `validate:compare`.
    - Test with equal files differing only in `generatedAt` (pass), with a changed figure (fails and prints its path), and with a changed `settingsHash` (fails). Do not touch `validation/` here.
    - _Requirements: 20.3, 20.4_

  - [ ] 19.3 Record the Scoreboard_Baseline
    - Run `npm run validate` on the unchanged engine and adapters tree. Have the script from 19.2 write `validation/scoreboard.baseline.json` as a copy without `generatedAt`; never edit anything in `validation/` by hand. Leave committing to the user.
    - Record the `settingsHash` in the task notes.
    - _Requirements: 20.1, 20.3_

- [ ] 20. Sentinel adapter, registry entry and scoreboard proof
  - Closed and unstarted until task 19 is done. Stop and report instead of editing if any step needs a change in `packages/engine`, `reference/`, `.kiro/steering/` or the settings file; name the file and the reason (Requirement 19.6).
  - [ ] 20.1 Add the `docs/SOURCES.md` row
    - Add one row for the sentinel witness before any registry code: the observatory's own witness, no third-party licence, collected under the sentinel privacy rules, with the credit line text the registry will read.
    - _Requirements: 19.2_

  - [ ] 20.2 Widen the shared adapter types
    - In `packages/adapters/src/types.ts` widen the witness type parameter of `AdapterResult` with a battery-shaped witness that carries `BatteryReport[]`; read the file first and choose the smallest change. Change no other existing type.
    - _Requirements: 19.4, 18.1_

  - [ ] 20.3 Add the registry entry
    - In `packages/adapters/src/registry/witness-registry.ts` widen `FamilyId`, `BlockId` and `RegistryEntry.id`, add a battery value to `RegistryEntry.kind`, and add one entry with its own block, `detects: false`, `feedsAttribution: true`, the credit line from 20.1, and no `cadenceFloor`.
    - _Requirements: 19.2, 19.3, 19.4_

  - [ ] 20.4 Write the adapter in `packages/adapters/src/sentinel/`
    - Split into modules of at most 150 lines: `parse.ts` (JSON parse and shape check per body, `malformed` and `unexpected_shape`), `report.ts` (per-report checks: missing or mistyped field, unknown extra key, negative or non-integer `t`, zone reduced to its country code, named skip reasons), `group.ts` (de-duplicate by `(id, t)`, sort by `t`, derive `wasCharging` from the previous report of the same id, none for a first report), `adapter.ts` (`parseSentinelReports`).
    - `SkipReport.read = kept + skipped`. The id is a grouping key only and appears in no display-facing field. No `node:` import, no `fetch`, no `Date.now()`. Never throws. Import the `SentinelReport` type from `packages/compact`.
    - _Requirements: 18.1 to 18.9, 10.2_

  - [ ] 20.5 Add the synthetic fixtures
    - Under `fixtures/sentinel/`: a normal sequence, a change from charging to battery, a duplicate `(id, t)`, a cell-suffix zone, and a malformed body. Each file carries a header saying it is synthetic. Add a row to `fixtures/README.md` stating "Synthetic. No recorded blackout sentinel data exists yet."
    - _Requirements: 18.10_

  - [ ] 20.6 Write the contract test `packages/adapters/src/sentinel/contract.test.ts`
    - Follow `packages/adapters/src/ripe-atlas/contract.test.ts`. Run the adapter over every file in `fixtures/sentinel/` and assert a non-throwing, well-shaped result; add exact-count checks for the duplicate and malformed fixtures.
    - _Requirements: 18.4, 18.5, 18.6, 18.10_

  - [ ] 20.7 Update the registry test and the tool-count test
    - Change the id set in `witness-registry.test.ts` from seven to eight, and `toHaveLength(7)` to `toHaveLength(8)` in `mcp/outage-lab/src/list-tools.test.ts`. Name each change in the final report.
    - _Requirements: 19.5_

  - [ ] 20.8 Extend the shared adapter files
    - Add a row for `parseSentinelReports` to the parser table of `robustness.property.test.ts`, and the adapter exports to `packages/adapters/src/index.ts` in the existing style. Confirm `boundaries.test.ts` walks the new folder with no edit.
    - _Requirements: 19.4, 18.7_

  - [ ] 20.9 Regenerate the `mcp-docs` section of `docs/KIRO.md`
    - Run `npm run mcp:docs`; check that only the registry listing changed.
    - _Requirements: 19.5_

  - [ ]* 20.10 Write property test for grouping and `wasCharging`
    - **Property 17: Grouping, deduplication and wasCharging derivation**
    - File: `packages/adapters/src/sentinel/grouping.property.test.ts`.
    - **Validates: Requirements 18.1, 18.2, 18.6**

  - [ ]* 20.11 Write property test for totality and skip accounting
    - **Property 18: The Sentinel_Adapter is total and its skip accounting is consistent**
    - File: `packages/adapters/src/sentinel/skip-accounting.property.test.ts`.
    - **Validates: Requirements 18.4, 18.5, 18.9**

  - [ ] 20.12 Prove the scoreboard is unchanged
    - Run `npm test`, then `npm run validate`, then `npm run validate:compare` against `validation/scoreboard.baseline.json`, ignoring `generatedAt`. It must report no difference. If it reports any, including `settingsHash`, revert the change that caused it or report the difference; do not edit `validation/` by hand.
    - _Requirements: 20.2, 20.3, 20.4_

  - [ ] 20.13 Write the final report
    - List every change made in `packages/adapters`, `mcp/outage-lab`, `docs/` and `fixtures/`. List the seven engine-side changes a sentinel family would need (design.md, "Changes this feature does not make"), none of them made. State that no choice is left open to the user (OI-7 and OI-11 are closed) and that whether `fusedDarkShare.value` is meaningful with no witnesses (OI-3) remains an assumption.
    - _Requirements: 19.5, 19.6, 19.7_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster first version. The only property tests not marked optional are 3.5 (Property 1) and 3.6 (Property 2), as Requirement 23.1 requires.
- Each task references the granular requirements it covers; Requirements 1 to 24 each appear in at least one task. Requirement 24 is stated in the working rules and in tasks 1.1, 1.3, 8, 12, 16, 17.1, 18.1 and 19.1.
- Task number 5 is unused: the sentinel report line was cut (OI-11), so no task has `encodeReportLine`, `decodeReportLine`, `FLS`, `--radio-line` or a node radio output. Requirement 10 now covers only the `SentinelReport` type (task 2.2).
- Doc generators live in `apps/radio` and `apps/node` because `scripts/` is outside the Requirement 24.1 paths.
- Tasks 1 to 18 never commit. Properties 17 and 18 and all of tasks 19 and 20 are gated by Requirement 24.4.
- Nothing in this plan is marked done.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["2.1", "2.2"] },
    { "id": 4, "tasks": ["2.3"] },
    { "id": 5, "tasks": ["2.4", "3.1", "3.2"] },
    { "id": 6, "tasks": ["3.3", "4.1", "7.1"] },
    { "id": 7, "tasks": ["3.4", "3.5", "3.6", "3.7", "3.8", "3.9", "3.10", "3.11", "3.12", "4.2", "4.3", "4.4", "6.1"] },
    { "id": 8, "tasks": ["6.2", "6.3", "6.4", "7.2"] },
    { "id": 9, "tasks": ["7.3"] },
    { "id": 10, "tasks": ["8"] },
    { "id": 11, "tasks": ["9.1", "10.1"] },
    { "id": 12, "tasks": ["9.2", "10.2", "10.3"] },
    { "id": 13, "tasks": ["9.3", "9.4", "10.4", "11.1"] },
    { "id": 14, "tasks": ["11.2"] },
    { "id": 15, "tasks": ["11.3"] },
    { "id": 16, "tasks": ["11.4", "11.5", "11.6"] },
    { "id": 17, "tasks": ["12"] },
    { "id": 18, "tasks": ["13.1"] },
    { "id": 19, "tasks": ["13.2", "13.3", "14.1", "15.1", "15.3"] },
    { "id": 20, "tasks": ["13.4", "13.5", "14.2", "15.2", "15.7"] },
    { "id": 21, "tasks": ["14.3", "14.4", "15.4"] },
    { "id": 22, "tasks": ["15.5", "15.6"] },
    { "id": 23, "tasks": ["15.8"] },
    { "id": 24, "tasks": ["16"] },
    { "id": 25, "tasks": ["17.1"] },
    { "id": 26, "tasks": ["17.2", "18.1"] },
    { "id": 27, "tasks": ["17.3", "18.2"] },
    { "id": 28, "tasks": ["18.3"] },
    { "id": 29, "tasks": ["19.1"] },
    { "id": 30, "tasks": ["19.2"] },
    { "id": 31, "tasks": ["19.3"] },
    { "id": 32, "tasks": ["20.1", "20.2"] },
    { "id": 33, "tasks": ["20.3", "20.4"] },
    { "id": 34, "tasks": ["20.5", "20.7", "20.8", "20.9"] },
    { "id": 35, "tasks": ["20.6", "20.10", "20.11"] },
    { "id": 36, "tasks": ["20.12"] },
    { "id": 37, "tasks": ["20.13"] }
  ]
}
```
