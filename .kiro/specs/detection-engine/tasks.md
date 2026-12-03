# Implementation Plan: detection-engine

## Overview

Implementation is TypeScript (strict, ES modules, Node 24), as fixed by the design. Work goes in this order: housekeeping, the registry declarations, the engine skeleton and its statistics primitives, the reference statistics and the acceptance gate in `npm run validate`, the settings file, then the nine pieces one task each, then levels and magnitude, the zone update, hindsight, the lab export, the detector run in the validator, the scoreboard and `docs/METHOD.md`.

The tasks are grouped by piece. Each piece's task includes its hand-computed example test and its fast-check property tests (`*.property.test.ts` next to the code), so no piece is merged untested. Property tests are required in this plan and none is marked optional. Every task is a required task.

Constraints that apply to every task:

- Do not modify anything under `reference/`, `fixtures/` (the Validator and the fetch script may only read it, apart from Task 8 which adds new IODA control files) or `.kiro/steering/`. Do not commit. Leave all changes in the working tree.
- `packages/engine` is pure: no `fetch`, no `Date.now()`, no `node:` import, no import from `adapters`, `apps` or `scripts`. Time and data are arguments. Test files may read the disk.
- Scratch files go in `.cache/` only. Never run a shell command that deletes or truncates content.
- Every fixed number lives in `packages/engine/src/settings/detector-settings.json` and nowhere else. No threshold is tuned by eye.
- Do not run `npm run fixtures:fetch` against the real hosts. The build machine cannot reach them. The fetch script is exercised with a fake `fetch` only.
- The words "power outage" and "blackout" appear in labels and text only when the kind is `electrical`.
- Real-data rule (Requirement 44): a task marked "Look at the data first" starts, before any code is written, with calls to the `window`, `target` and `compare` tools of `mcp/outage-lab` on the Events that the statistic or piece concerns. The task report names each call made and what it showed. A task report without those calls is not complete.
- Every task report names the files changed and the tests run.

## Tasks

- [x] 1. Housekeeping: remove scratch files from the repository root
  - Delete `a.mjs` and `t1.mjs` from the repository root. Check that no file refers to them first, with a text search.
  - Add a test `scripts/scratch-files.test.ts` that fails when a `*.mjs` or `*.cjs` scratch file such as `a.mjs` or `t1.mjs` sits in the repository root, and a note in the task report that scratch files go in `.cache/`.
  - _Requirements: 46_

- [x] 2. Witness registry declarations in `packages/adapters`
  - Add to the registry types and entries, as plain mandatory data: per Family its `block`, `detects`, `feedsAttribution` and optional `baselineSlot` (radio only, 5 minutes); per signal an evidence flag (true for `Load` of energy-charts and `real` of Red Eléctrica only); per frequency series the Zones that it serves (its synchronous area).
  - Split the energy-charts `frequency` signal out of the Family `grid` into the new Family `grid-frequency` (block `grid-frequency`, detects no, feeds attribution yes). Declare the nine Families, blocks and markers of Decision 2 exactly.
  - A Family with no block is a type error, not a block of its own.
  - Extend `packages/adapters/src/registry/witness-registry.test.ts`: every Family has the three mandatory facts; the values of Decision 2; the Families that need the internet to speak (`ripe-atlas-probes`, `ioda-active-probing`, `ioda-telescope`, `ioda-search-traffic`, `citizen-sensors`, `radio`) all have feeds attribution = no; only `Load` and `real` carry the evidence flag; frequency serves a non-empty list of Zones; `forecast` and `scheduled` stay in `grid`. Change nothing else in `packages/adapters`.
  - _Requirements: 30, 42, 43_

- [x] 3. Engine package skeleton, public types and boundary test
  - Create `packages/engine` (`package.json` with no dependency, `tsconfig.json`, `src/index.ts` re-exports only). Remove the placeholder source and its placeholder tests.
  - Write `src/types/` as in the design: `Zone`, `BlockId`, `FamilyId`, `Fact`, `IntervalFact`, `Unit`, `Certainty`, `WitnessDescriptor`, observation and `Bin` types, `ZoneResult` with its non-Fact fields, `EngineError`, `EngineResult`, and the settings types. `Fact` is exactly `{ value, unit, sourceId, observedAt, retrievedAt, certainty }` with timestamps as UTC epoch seconds.
  - Write `src/boundaries.test.ts`: fails when a non-test engine file imports from `adapters`, `apps` or `scripts`, imports a `node:` module, or calls `fetch` or `Date.now()`.
  - Property tests in `src/types/fact.property.test.ts`: a Fact builder never produces a `value` outside the stated unit range for probabilities and shares (0 to 1), and the round trip of a Fact through JSON is the identity.
  - _Requirements: 1, 2, 24_

- [x] 4. Statistics primitives
  - Look at the data first: use `window` on one probe-count series of the Iberian Event to see the counts and spreads that the median and MAD will run on. The report names the calls.
  - Implement `src/stats/`: `median` and `mad`; `lgamma` (Lanczos); the regularised incomplete beta in both tails (`ln I` and `ln(1 - I)`, by continued fraction); `betaMeanVariance`, `betaMatch`, `betaQuantile` and the 90 % interval with widening until it contains the estimate (`intervalWidened`); `lnUpperTail` and `lnPhiDifference` without cancellation in either tail.
  - Example tests with literals worked by hand: `I(0.1; 5, 7) = 0.00275`; `0 of 3` Jeffreys mean 0.125 and standard deviation 0.148; the `Beta(0.01, 1)` widening case; `lnPhiDifference` in both far tails; median of an even count.
  - Property tests: `I` is monotone in `x` and stays in 0 to 1; the quantile inverts the distribution function within a stated tolerance; the interval always lies in 0 to 1 and contains the estimate; `lnPhiDifference` is finite for every finite pair and symmetric under the mirror of its arguments.
  - _Requirements: 3, 15, 44_

- [x] 5. Reference statistics, part 1: probe, observatory, routing, control and earlier weeks
  - Look at the data first: use `window` on the probe, IODA and routing statistics of the Iberian and Argentine Events, and `target` and `compare` on the same statistics, before writing them. The report names the calls and what they showed.
  - Implement as pure functions in `src/reference-statistics/` over input types that the engine declares structurally: `probeStatistic` (20-minute windows in 5-minute steps, 93 windows, ties to the later window), `observatoryStatistic`, `routingStatistic`, `controlStatistic` with the settings table of eight rows and the quantiles, and the earlier-week statistics (`earlierWeekZones`, `earlierWeeksSummary`) with their zones counted as in `reference/METHOD.md`.
  - Follow `reference/METHOD.md` literally, including the median of an even count, the rounding, and null (not zero) for a missing value.
  - Example tests: hand-built inputs for each function, including the four hand-checked earlier-week zones named in the design, a tie between two windows, a zero `probesConnected`, and a zero pre-median.
  - Property tests: the earlier-week figures add up (zones counted equal the sum over events and weeks), and are ordered as the reference orders them; the peak window of the probe statistic is invariant to the order of the input records.
  - _Requirements: 4, 5, 6, 7, 38, 44_

- [x] 6. Reference statistics, part 2: heartbeat, grid and frequency
  - Look at the data first: use `window`, `target` and `compare` on the Sensor.Community, WSPR, energy-charts and Red Eléctrica statistics of the Iberian Event before writing them. The report names the calls and what they showed.
  - Implement `heartbeatStatistic`, `gridStatistic` and `frequencyStatistic` in `src/reference-statistics/`, as written in `reference/METHOD.md`: a null is a value the source did not publish and is never read as zero, series matched by name, Red Eléctrica `real` taken as published, and no rescaling or relabelling of its figures.
  - Add `flatten.ts`, which turns the typed results into the names and kinds used by the lab.
  - Example tests: a null in `post` is counted in `missingAfter` and not as zero; first second of the minimum frequency; median of an even count; `reportingBefore` zero gives null; a Red Eléctrica value passes through unchanged.
  - Property tests: a null never changes `minAfter`; shuffling the points of a series never changes any figure; `silentShare` stays in 0 to 1 whenever it is not null.
  - _Requirements: 8, 9, 34, 44_

- [x] 7. `npm run validate`: wiring, fixture discovery and the acceptance gate
  - Create `scripts/validate/` with `main.ts`, `wiring.ts` and `fixture-discovery.ts`. The wiring maps adapter output into the engine's input types and is the only place that does. Replace the placeholder `validate` script in `package.json`.
  - Fixture discovery finds IODA files by `entityCode` for controls, the earlier-week files for IODA and RIPE Atlas (weeks 1 to 3), and grid fixtures by name for any Event, so a new grid fixture needs no code change.
  - Compare the engine results with `reference/expected.json`, `reference/iberia-witnesses.json` and `reference/earlier-weeks.json`: counts, window starts, timestamps, lists and values in seconds, hertz and megawatts exactly; ratios and shares within 0.02. Never compare `iberia2025OtherWitnesses`. List each mismatch with path, expected and computed value.
  - Report "not run" for a missing fixture (including the git-ignored IODA and RIPEstat ones) and "partial" when everything that could run passed. An adapter error is reported apart from both. Exit codes: 0 pass or partial, 1 mismatch, 2 adapter error or crash.
  - Write nothing inside `reference/` or `fixtures/`, and no IODA or RIPEstat payload anywhere.
  - Tests: a unit test for each comparison rule, for the three outcomes and for the exit codes, with a fake file system; a unit test that a grid fixture of another Event with the Iberian file names is found by name.
  - _Requirements: 10, 31, 38, 45_

- [x] 8. Fetch script: IODA controls
  - Extend `scripts/fixtures-fetch/main.ts` and `run.ts` with the jobs for `controls.json` and `controls.minus<K>w.json` (one multi-country response per Event and window, 52 requests) and a per-request timeout of 120 seconds.
  - Add `scripts/validate/ioda-controls.ts`, which selects one country from a multi-country response by `entityCode`. A country absent from the response is missing, never zero.
  - Tests with a fake `fetch`: the 52 jobs are produced, a timeout is reported as a failure of that job only, an existing file is not overwritten, and the selection by `entityCode` handles a missing country.
  - _Requirements: 39_

- [x] 9. Settings file, canonical hash and measured cadence floors
  - Create `src/settings/detector-settings.json` with every number of the design's settings table, each carrying its kind (`derived`, `measured` or `assumption`) and, for an assumption, its meaning in one sentence. The assumptions are the ones in Decision 46 (fusion variance rule, window `M = 5`, `q = 0.5`, Innovation_Gate 4, Drop_Scale 10, Late_Window 12, drift half-life 4 weeks, `episodeQuietBins` 3, disagreement threshold 0.25) and are listed together in one field. No `gateRelearnBins`, `levelMaxDrop`, `detectionThreshold` or drift term.
  - Write `settings.ts` (type, loader, derived values: onset threshold from the false-alarm target, Block_Threshold `ln(1 / blockErrorRate)`, the two HMM transition probabilities from outages per year and expected length) and `settings-hash.ts` (canonical JSON and FNV-1a).
  - Write `scripts/measure-cadence.ts`, which measures the Cadence_Floor of each heartbeat source from the committed fixtures and writes it, with the names of the files it came from, into the settings. Write `scripts/measure-cadence.test.ts`, which measures again from the same files and compares.
  - Tests: every setting has a kind; the derived formulas give `1 / 105,192` into outage, `1 / 72` out and a resting probability of about 0.0007; the hash of the committed file equals a literal; the cadence test.
  - Property tests: the canonical JSON and hash do not depend on the key order of the input; the derived transition probabilities lie strictly in 0 to 1 for every positive pair of inputs.
  - _Requirements: 25, 35, 37_

- [x] 10. Checkpoint: the acceptance gate
  - Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run validate`. Fix failures in this spec's files.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 10_

- [x] 11. Piece 1: baseline and slot
  - Look at the data first: use `window` and `compare` on the IODA series of the Iberian and Argentine Events and their weeks 1 to 3 to see how many weeks of history exist and how the hour-of-week medians behave. The report names the calls and what they showed.
  - Implement `src/baseline/baseline.ts`: robust median and spread by hour of week over the last 8 weeks, the slot ring with the optional shorter slot (5 minutes for radio only), the Same_Day_Baseline when fewer than two earlier weeks exist (minimum 4 bins, otherwise no evidence), and the output naming the baseline kind and the number of weeks. History is never invented.
  - Tests: a hand-computed median and spread for three weeks; cold start falls back to the same-day window and says so; a zero spread is reported as "no spread"; the chronic mass disconnection artefact (a zone such as CN or IR) has its own per-zone baseline and does not alarm.
  - Property tests: the baseline does not depend on the order in which weeks arrive; the median stays between the minimum and maximum of the values used; the same-day baseline never uses the bin being judged.
  - _Requirements: 11, 28, 43, 44_

- [x] 12. Piece 2: fleet drift
  - Implement `src/baseline/fleet-drift.ts`: an exponentially weighted moving average per family that follows the slow change of fleet size between weeks, with the half-life of the settings, frozen while an Episode is open.
  - Tests: a hand-computed update; the value does not move while an Episode is open; it moves again once the Episode closes.
  - Property tests: the drift estimate stays between the smallest and largest input seen; with a constant input it converges to that input; a frozen drift is unchanged by any sequence of inputs.
  - _Requirements: 11_

- [x] 13. Piece 3a: evidence from device and heartbeat witnesses
  - Look at the data first: use `window` and `target` on the probe, Sensor.Community and WSPR statistics of the Iberian Event to see the real `n`, `k` and silence rates, including the top-of-hour dip of radio receivers. The report names the calls and what they showed.
  - Implement `src/evidence/device-evidence.ts` with the pooled Jeffreys `p0 = (silent + 0.5) / (devices + 1)` and the evidence `ln` of the outage probability of `k` silent over the binomial at `p0`, using `ln(1 - I)`. Implement `heartbeat-silence.ts`: the Gap_Ring, the Usual_Interval as median gap never below the measured Cadence_Floor, silence after the margin (initial 3), and devices with fewer than four gaps excluded from `n`.
  - Handle staleness and unreachable sources here: a stale or unreachable source contributes zero evidence and is reported apart from "devices went quiet". A browser battery report that cannot be read counts as nothing.
  - Hand examples: 0 silent of 10 at `p0 = 0.3` is `-ln 11 = -2.398`; 4 of 10 at `p0 = 0.1` is `2.200`; 11 of 100 gives `-2.758` and 22 of 200 gives `-3.007`.
  - Property tests: evidence never falls when `k` rises at fixed `n` and `p0` (Property 2); at `k = 0` it is `-ln(n + 1)` for every `p0` (Property 7); a stale or unreachable source adds zero (Property 6); devices with fewer than four gaps change nothing (Property 17).
  - Known-artefact tests: a probe that disconnects several times in a window counts once; a citizen sensor is judged against its own rhythm; the radio top-of-hour dip is compared like with like.
  - _Requirements: 12, 13, 28, 44_

- [x] 14. Piece 3b: evidence from level witnesses
  - Look at the data first: use `window`, `target` and `compare` on the Red Eléctrica demand, energy-charts `Load` and `frequency` series of the Iberian Event, and on IODA series, to see the real drops in baseline-spread units. The report names the calls and what they showed.
  - Implement `src/evidence/level-evidence.ts`: deviation from the hour-of-week baseline in spread units, a local-level Kalman filter, the evidence `z²/2 + ln(√(2π)/D) + ln(Φ(z + D) - Φ(z))`, the Innovation_Gate (an innovation beyond it predicts only when no Episode is open), the Frozen_Filter while an Episode is open, missing values adding nothing, and a zero spread giving no evidence. Frequency uses the two-sided form and serves attribution only. Only demand signals with the evidence flag give evidence.
  - Hand examples with `D = 10`: `z = 0` gives `-2.077`, `z = -4` gives `6.616`, `z = +4` gives `-3.744`. Trace by hand a drop of ten bins with an Episode open (frozen) and a step that persists with none open (corrects again at the first bin `m ≥ 2 (Δ/g)² - 1`, bin 17 for `Δ = 12`, `g = 4`).
  - Property tests: a rise never raises evidence (Property 25); missing values match a shortened series (Property 13); a frozen filter does not move while an Episode is open (Property 30); frequency evidence is the same for a deviation and its mirror (Property 31); a signal without the evidence flag changes nothing that is weighed (Property 32); changing `D` shapes the evidence and does not cap it (Property 33); with one family and no noise the filter returns its own measurement (Property 24, first half).
  - _Requirements: 14, 28, 34, 42, 44_

- [x] 15. Piece 4: dark share per family
  - Implement `src/dark-share/family-dark-share.ts` and `interval.ts`: a Beta estimate from a Jeffreys prior over a window of `M` bins, parameters adding up to at most `n + 1`, the prior never forgotten, the memory cut when an Episode opens or closes, and a 90 % interval from the 5th to the 95th percentile of the matching Beta, widened until it contains the estimate, with the `intervalWidened` flag and the interval 0 to 1 flagged when mean and variance fit no Beta.
  - Hand examples: 0 silent of 3 gives mean 0.125 and standard deviation 0.148, and still does after 100 bins; after a step from none silent to all silent the mean is above one half within three bins; the `Beta(0.01, 1)` widening case.
  - Property tests: probability and share bounds (Property 1); three devices are never certain (Property 10); the non-strict Beta-Binomial identity, where the mean moves from the prior towards `k / n` and never passes it (Property 21); the parameter cap and the unforgotten prior (Property 27).
  - _Requirements: 15, 44_

- [x] 16. Piece 5: late data
  - Implement `src/late-data/late-window.ts`: the last `L` bins per family and a copy of the zone's state at the start of the window; an observation that arrives late corrects its own bin and the recursions are replayed from the copy. Figures inside the window are marked provisional. The replay scope is as in "Late-data replay scope" of the design.
  - Tests: a hand-computed example of one late bin changing a later figure; a bin older than the window is rejected with a stated reason; provisional flags are set inside the window and cleared outside it.
  - Property tests: delivering an observation late and replaying matches delivering it on time (Property 11); the snapshot is unchanged by the replay of a bin that did not change.
  - _Requirements: 16, 24_

- [x] 17. Piece 6: onset CUSUM and threshold calibration
  - Look at the data first: use `window` and `compare` on the control zones of the Iberian Event and on the earlier-week files of weeks 2 and 3 to see what quiet weeks look like before the calibration factor is written. The report names the calls and what they showed.
  - Implement `src/onset/cusum.ts`: one capped CUSUM of the evidence per family, run on data time, no drift term, capped at twice the threshold; inside a block the family sums combine as the weighted mean (weights proportional to devices expected, adding to one, equal when none are expected), and the zone statistic is the sum over blocks; the onset is the earliest time at which a contributing family last stood at zero. Threshold `ln(bins per day × zones ÷ false alarms allowed per day)` times a calibration factor.
  - Add `scripts/validate/calibration.ts`, which calibrates the factor on the earlier-week windows of weeks 2 and 3 only, and lists the calibration windows and the measurement windows (the Event windows and week 1) so that the two lists never share a window.
  - Tests: hand-computed CUSUM steps; the calibration windows and measurement windows are disjoint.
  - Property tests: with one family the zone CUSUM equals that family's CUSUM (Property 19); constant evidence `e` grows the sum by exactly `e` per bin until the cap (Property 20); block and fusion weights sum to one (Property 28, onset half); one block gives that block's evidence (Property 23, onset half).
  - _Requirements: 17, 47, 44_

- [x] 18. Piece 7: two-state hidden Markov model and Episode lifecycle
  - Implement `src/p-outage/hidden-markov.ts`: normal and outage states, forward step with transition probabilities from the two settings, the likelihood ratio of the states equal to `exp(E)`, evidence added across independent blocks and averaged inside a block with the same weights as the onset, and no interval on P(outage).
  - Implement `src/levels/episode.ts`: an Episode opens at the first watch; it closes when P(outage) falls below one half after having reached it, or, if it never did, when the zone statistic stays below the onset threshold for `episodeQuietBins` bins; a new Episode needs the zone statistic below the threshold first; the label "recovering" when the fused dark share has fallen below half its peak.
  - Hand examples: one forward step with a stated evidence; the resting probability 0.00068; each way an Episode closes, including the quiet close.
  - Property tests: probabilities stay in 0 to 1 (Property 1); with no evidence the model settles at its stationary distribution (Property 22); one forward step multiplies the odds by `exp(E)` times the prior transition (Property 26); one block gives that block's evidence (Property 23, model half); block weights sum to one (Property 28, model half).
  - _Requirements: 18, 36, 21_

- [x] 19. Piece 8: attribution
  - Look at the data first: use `window`, `target` and `compare` on the Iberian grid demand and frequency, and on the routing ratios of the reference events, to see what the attribution will be fed and how many routing ratios are intact. The report names the calls and what they showed.
  - Implement `src/attribution/sprt.ts` and `weights.ts`: a sequential test started at the Episode onset, absorbing at the first threshold crossed (statistic and answer frozen until the Episode closes, changed only by a replay inside the late window), three answers (electrical, internet disruption, undetermined), fed only by families that feed attribution. Grid demand adds bin by bin; frequency is two-sided and one series serves every zone of its synchronous area; routes count once per Episode, with the weight from counts in the reference set with a Jeffreys prior and one half where no reference case exists; the silence of a witness that needs the internet weighs zero.
  - Expose `attributionCalibration: "uncalibrated"` while no internet-only Event is in the reference set, and `routesIntactThreshold`, read from the settings.
  - Show by test with numbers that routes alone cannot cross a threshold, so an Event seen only by internet witnesses stays undetermined.
  - Property tests: silence of a non-attributing family leaves attribution unchanged (Property 12); the kind is stable after its first crossing (Property 29); a signal without the evidence flag changes nothing that is weighed (Property 32, attribution half).
  - _Requirements: 19, 42, 44_

- [x] 20. Piece 9: fused dark share
  - Implement `src/dark-share/fused-dark-share.ts`: the family estimates of one bin combined in information form, with no memory of its own; each family a measurement with the mean and variance of piece 4; across independent blocks information adds; inside a block weights are inverse-variance and add to one, with the variance rule of the settings. Add the disagreement field: when families disagree by more than the threshold, show both, never an average only.
  - Hand example: two families in one block and two blocks, each computed by hand.
  - Property tests: the fused estimate lies within the range of its families (Property 8); the interval is never narrower than the best family of its block (Property 9); with one family and no noise it returns that family's own measurement (Property 24, second half).
  - _Requirements: 20, 32_

- [x] 21. Levels, kind labels, magnitude and Fact assembly
  - Implement `src/levels/levels.ts` and `magnitude.ts`: "watch" when the zone statistic crosses its threshold (one block is enough); "confirmed" when, in addition, two or more independent blocks each stand above `ln(1 / blockErrorRate)`; only "confirmed" raises an alert and the alert names the kind from piece 8; the words "power outage" and "blackout" only for the electrical kind, otherwise "disruption" with "internet" or "cause undetermined". Magnitude is log10 of person-hours with an interval mapped from the dark-share interval, marked "calibrated" only where official ground truth exists, and never produced without a population.
  - Assemble every figure of `ZoneResult` as a `Fact` with source, observation time, retrieval time and certainty (`measured`, `inferred`, `official`, `reference`). Red Eléctrica figures keep their source name and date of last update.
  - Tests: a zone with one block can never reach "confirmed"; a "confirmed" of kind undetermined says "disruption, cause undetermined"; a hand-computed magnitude.
  - Property tests: a normal witness never raises the level (Property 5); the word "blackout" appears only with the electrical kind (Property 16); the magnitude interval contains the estimate (Property 18).
  - _Requirements: 2, 21, 22, 34_

- [x] 22. Zone update, determinism and CPU benchmark
  - Implement `src/zone-update.ts` in the order fixed by "Order of one update" in the design: input checks and staleness, baselines, evidence, dark shares, late-data window, onset, hidden Markov model, attribution, fusion, levels, magnitude. State is plain serialisable data that round-trips through JSON.
  - Add `scripts/validate/benchmark.ts`: the median time of one zone update on Node, labelled as a proxy for the Worker, which passes under 5 ms and reports the figure with the machine-independent operation count.
  - Tests: the first update of a zone with no history; a full hand-checked trace of a short synthetic outage through every piece; a source that cannot be reached is not evidence of an outage; the JSON round trip of the state.
  - Property tests: the same inputs give the same output (Property 4); the order in which witnesses arrive within one bin does not change the output (Property 3); stale or unreachable witnesses contribute zero (Property 6); a family that does not detect leaves every detection output unchanged (Property 15).
  - _Requirements: 1, 12, 24, 27_

- [x] 23. Hindsight re-run
  - Implement `src/hindsight/hindsight.ts`: after an Episode has closed, run the same update loop again once every late observation is in; the output is labelled "hindsight" and never replaces what was published in real time.
  - Tests: a hand-built Episode with one late bin gives a different hindsight curve and an unchanged real-time curve; a hindsight figure always carries the hindsight label.
  - Property tests: with no late observations the hindsight curve equals the real-time curve; running hindsight twice gives the same output.
  - _Requirements: 23, 24_

- [x] 24. Checkpoint: the engine
  - Run `npm run lint`, `npm run typecheck` and `npm test`. Fix failures in this spec's files.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 27_

- [x] 25. Engine statistics export and the outage-lab tests
  - Look at the data first: call the `compare` tool of `mcp/outage-lab` as it stands (expecting "not built yet") and then after the export exists, and report both. The report names the calls and what they showed.
  - Implement `src/statistics/engine-statistics.ts` (`engineStatisticsFor(eventId, statistic)`, a synchronous lookup with no data argument) over the generated `src/generated/engine-statistics-table.ts`, which `npm run validate` writes from the figures that the reference statistics computed through `scripts/validate/statistics-table-writer.ts`. The engine reads no fixture. Tests resolve `@flatline/engine` to the engine source through the Vitest alias (Decision 58), so no build is needed before `npm test`.
  - Update `mcp/outage-lab/src/server.test.ts` (the two tests that expect the engine to be missing) and the first test of the group "compare with the real repository" in `mcp/outage-lab/src/compare-tool.test.ts` (around line 64), which keeps its "not built yet" state under test with `vi.doMock` of `@flatline/engine`.
  - Tests: the lookup returns the names and kinds of the reference file; an unknown event or statistic gives a stated absence; where the engine value equals the reference value, `compare` and the Validator agree on pass or fail; the generated file carries a header naming the script and inputs.
  - _Requirements: 41, 44_

- [x] 26. Detector run in the validator: events, controls, ablation and accounting
  - Run the detector over the Event windows and the Control_Zone windows inside `scripts/validate`. Use the calibration windows of weeks 2 and 3 for the factor and the Event windows with week 1 for false alarms. Add `scripts/validate/control-accounting.ts`.
  - Report: events detected out of events with the kind and the minute it was given; detection delay; false alarms per zone-hours of control by level and by kind, with the exact one-sided 95 % Poisson upper limit (`2.996 / N` when none is seen, `4.744 / N` for one, `6.296 / N` for two); control zone-hours counted by the number of blocks with data and separately those with a grid witness; every `confirmed` in a control zone listed with zone, window, level and kind; the settings table with delay printed as "not defined"; results split by baseline kind; the heartbeat comparison on the Iberian Event; the number of Events with a grid witness.
  - Run the ablation: the same figures with each of the nine pieces removed in turn, and say which piece changes no figure. Run the same detector with IODA and RIPEstat removed and report that table as well.
  - Tests: a hand-built control set with a known count of false alarms by level and kind; zero false alarms prints the exact limit `2.996 / N`; the calibration and measurement window lists are disjoint; a zone with one block cannot appear as `confirmed`.
  - Property tests: the zone-hour strata add up to the total zone-hours; every false alarm counted appears in the list of alerts.
  - _Requirements: 26, 40, 45, 47_

- [x] 27. `npm run validate` writes the scoreboard
  - Implement `scripts/validate/scoreboard.ts`: write `validation/scoreboard.json` with a top-level `headline` object (the one that the lab's scoreboard tool returns as it is), and `validation/SCOREBOARD.md` with the sections of the design in order. Both start with a generated header naming the script, the input files, and the settings hash. Write nothing by hand and no figure that the run does not compute. Say that `iberia2025OtherWitnesses` are hand measurements with different bins.
  - Keep exit codes as in Task 7 and add: a scoreboard that cannot be written exits 2. A "partial" result still writes the scoreboard and names the missing fixtures.
  - Look at the data first: call the `scoreboard` and `compare` tools of `mcp/outage-lab` after the run and report what they show against the file written.
  - Tests: the header names the script and inputs; the Markdown and JSON carry the same numbers; no IODA or RIPEstat payload or series appears in either file; exit codes for pass, partial, mismatch and write failure.
  - Property tests: the headline says what the body says, field by field (Property 35); every figure of the Markdown is found in the JSON.
  - _Requirements: 10, 26, 33, 40, 44_

- [x] 28. `docs/METHOD.md`
  - Write `docs/METHOD.md` as prose that cites generated figures by file and field and types no statistical figure. It records each Decision with its reason, lists the assumptions together as in the settings file, and states: that `routesIntactThreshold` of 0.90 was chosen after the fifteen routing ratios of the reference set were seen; that the attribution is uncalibrated while no internet-only Event is in the reference set; the dilution inside a block (Decision 44); the Red Eléctrica handling; what the engine cannot tell (a blackout under backup power in reachable hosts, an internet-only disruption with no grid witness, customer counts, any date of a future blackout).
  - Add a test that fails when the document types a number that the scoreboard computes, and when the word "blackout" appears in a sentence about a non-electrical kind.
  - _Requirements: 29, 33, 35_

## Notes

- Property tests are required in this plan and sit in the same task as their piece, next to the code, in `*.property.test.ts` files. Each property of the design is named in the task that owns it. Property 14 does not exist in the design.
- Tasks 5, 6 and 7 share `reference-statistics/` and `scripts/validate/`, so they are in different waves.
- Requirement numbers are given at requirement level because the tasks cover them by group.
- "Look at the data first" tasks need the lab tools of `mcp/outage-lab`. The task report must name the calls.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2", "3"] },
    { "id": 2, "tasks": ["4"] },
    { "id": 3, "tasks": ["5", "8", "9"] },
    { "id": 4, "tasks": ["6"] },
    { "id": 5, "tasks": ["7"] },
    { "id": 6, "tasks": ["10"] },
    { "id": 7, "tasks": ["11"] },
    { "id": 8, "tasks": ["12", "13"] },
    { "id": 9, "tasks": ["14", "15"] },
    { "id": 10, "tasks": ["16"] },
    { "id": 11, "tasks": ["17"] },
    { "id": 12, "tasks": ["18"] },
    { "id": 13, "tasks": ["19"] },
    { "id": 14, "tasks": ["20"] },
    { "id": 15, "tasks": ["21"] },
    { "id": 16, "tasks": ["22"] },
    { "id": 17, "tasks": ["23"] },
    { "id": 18, "tasks": ["24"] },
    { "id": 19, "tasks": ["25"] },
    { "id": 20, "tasks": ["26"] },
    { "id": 21, "tasks": ["27"] },
    { "id": 22, "tasks": ["28"] }
  ]
}
```
