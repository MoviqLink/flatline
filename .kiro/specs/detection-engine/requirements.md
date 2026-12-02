# Requirements Document

## Introduction

This feature builds the pure TypeScript engine that reads witness output and says, for a zone and a moment, how likely an electrical outage is, which witnesses say so, how large the dark share is, and whether the failure looks electrical or like an internet disruption. The engine must first prove itself: it must reproduce the independent reference analysis of 13 reference events before the detector is trusted.

The feature has three parts:

- **Part 1, the acceptance gate.** The reference statistics of `reference/METHOD.md` (probe, observatory, routing, control, heartbeat, grid), computed on adapter output, and `npm run validate`, which compares them with `reference/expected.json` and `reference/iberia-witnesses.json`.
- **Part 2, the detector.** The nine recursive pieces of `.kiro/steering/science.md`, plus levels, magnitude and the hindsight re-run. That list is the design, and `science.md` is the model: where this document and `science.md` differ, `science.md` wins. No tenth piece is added.
- **Part 3, the properties.** Fast-check properties, and a hand-computed example for every recursion.

Scope: `packages/engine`, the validation script in `scripts/`, the fixture download script `scripts/fixtures-fetch` (Requirement 39 only), `validation/scoreboard.json`, `validation/SCOREBOARD.md`, `docs/METHOD.md`, and the declarations in the witness registry of `packages/adapters` with its test (block, detects, feeds attribution, baseline slot, and per signal whether it gives evidence, Requirement 30). Nothing else in `packages/adapters` changes. The generated engine statistics module and the `engineStatisticsFor` export that serve `mcp/outage-lab` (Requirement 41) are in scope, and so is the update of two tests in `mcp/outage-lab/src/server.test.ts`. Out of scope: fetching live data, storage, the UI, new witnesses, and any change to `reference/`.

Facts used by this spec:

- The adapters in `packages/adapters` return three witness shapes: `DeviceWitness` (populations and up/down events), `LevelWitness` (regular or irregular series, with null for a value the source did not publish) and `HeartbeatWitness` (devices and reports, with no down event). They are specified in `.kiro/specs/witness-adapters` and `.kiro/specs/field-witnesses`.
- The Witness_Registry holds, per signal, a `family`, and per witness a `maxAgeSeconds`, a credit line and a `storable` flag. Before this spec it holds no block and no detects or feeds-attribution marker, and it puts the grid frequency in the same family `grid` as generation, load and demand.
- `fixtures/ioda/` and `fixtures/ripestat/` are git-ignored. They may be absent on a machine. The other fixtures are committed.
- The fixtures of IODA are the only recorded history before the event window: `<CC>.minus1w.json`, `<CC>.minus2w.json` and `<CC>.minus3w.json` hold the same hours one, two and three weeks earlier. The other witnesses have the window `[onset - 5 h, onset + 3 h)` only. The RIPE Atlas files of the earlier weeks (`connections.minus<K>w.json.gz` and `probes.minus<K>w.json.gz`) are now committed, and `reference/earlier-weeks.json` holds their reference figures (Requirement 31). IODA also holds, per Event and window, one multi-country file `controls.json` and `controls.minus<K>w.json` (Requirement 39).
- `reference/onsets-verified.json` gives `verifiedOnsetUtc` for each event. Cuba differs from the assumed onset by seven minutes. Czechia has no verified minute.
- `iberia2025OtherWitnesses` in `reference/expected.json` holds figures measured by hand with different bins and scopes. It is not computed by `reference/METHOD.md`.
- `structure.md` says the engine never imports from adapters, apps or scripts, and `reference/` is read-only.

## Decisions

The open points of the first version of this spec are decided as follows. `docs/METHOD.md` records them with their reasons (Requirement 29). Decisions 17 to 32 come from the second revision, after `science.md` was rewritten. Decisions 33 to 52 come from the third revision (earlier-week fixtures, honest controls, the lab tools). Decisions 53 to 58 align this document with `design.md`. Where a later decision replaces an earlier one, the earlier one says so.

1. **Placement of the reference statistics.** The Reference_Statistics live in `packages/engine` as pure functions over the input types that the engine declares itself, structurally. The wiring from adapter output to those types stays in `scripts/validate`. The engine imports nothing from adapters.
2. **Families, blocks and markers.** Each family is declared once in the Witness_Registry with three mandatory facts: its block, whether it detects, and whether it feeds attribution. The registry type makes all three mandatory. The engine receives them as plain data in the Witness_Descriptor. The declared values are:

   | Family | Block | Detects | Feeds attribution |
   | --- | --- | --- | --- |
   | RIPE Atlas probes (`ripe-atlas-probes`) | `atlas` | yes | no |
   | IODA active probing (`ioda-active-probing`) | `ioda` | yes | no |
   | IODA telescope (`ioda-telescope`) | `ioda` | yes | no |
   | IODA search traffic (`ioda-search-traffic`) | `ioda` | yes | no |
   | Routing, from IODA BGP and RIPEstat (`routing`) | `routing` | no | yes |
   | Citizen sensors (`citizen-sensors`) | `citizen-sensors` | yes | no |
   | Radio receivers (`radio`) | `radio` | yes | no |
   | Grid generation, load and demand, from energy-charts and Red Eléctrica (`grid`) | `grid-operator` | yes | yes |
   | Grid frequency (`grid-frequency`) | `grid-frequency` | no | yes |

   - A block groups families whose measurement errors are correlated because they share measurement infrastructure or the same underlying data. Two families that go quiet for the same real cause are not one block for that reason. RIPE Atlas and IODA are therefore two blocks, and together they can reach `confirmed`.
   - The registry currently puts the signal `frequency` of energy-charts in the family `grid`. This spec splits it into the family `grid-frequency`.
   - The registry also declares, per signal, whether it gives evidence (Decision 42), per Family its `baselineSlot` (Decision 38), and per frequency series the Zones that it serves (Decision 43). These three fields are added by Requirement 30.
   - A family with no declared block is an input error. It is not a block of its own. This replaces the earlier fallback.
   - Routing does not detect, because routes can stay intact through a national blackout. The grid frequency does not detect, because it is not tied to one zone. Only families that detect feed evidence, the CUSUM, the hidden Markov model, the dark share and the levels. Only families that feed attribution feed the sequential test.
   - "Needs the internet to speak" is not a separate field. A family needs the internet to speak when its signal exists only while its devices have connectivity. Every such family is declared with feeds attribution = no, so its silence cannot move the attribution. The registry test asserts this for `ripe-atlas-probes`, `ioda-active-probing`, `ioda-telescope`, `ioda-search-traffic`, `citizen-sensors` and `radio`.
   - The level `confirmed` confirms a disruption. The kind comes from the attribution: `electrical`, `internet_disruption` or `undetermined`. Every output at the level `confirmed` carries the kind. The words "power outage" and "blackout" appear in engine labels, in the Scoreboard text and in `docs/METHOD.md` only when the kind is `electrical`.
   - The Scoreboard adds, per event, the kind that the engine gave and the minute at which it gave it.
3. **Baseline cold start.** History is never invented. The Engine uses the same-hour-of-week values that exist, up to 8 weeks. With fewer than two earlier weeks for a family and zone, the baseline is the same-day window that `reference/METHOD.md` uses for that statistic. The output names the baseline kind and the number of weeks behind it. With the same-day baseline, a family whose window has too few bins to estimate a spread gives no evidence. Design fixes that minimum number of bins and argues it (confirmed at 4 by Decision 18). The Scoreboard reports its figures split by baseline kind.
4. **P(outage) has no interval.** How sure the engine is shows in the probability, the level and the provisional flag. Intervals belong only to the dark share per family, the fused dark share and the magnitude. The interval of a dark share is a 90 % interval, from the 5th to the 95th percentile of a Beta distribution with the same mean and variance. It lies inside 0 to 1 and contains the estimate. When the mean and variance fit no Beta distribution, the interval is 0 to 1 and the output says so. If design finds a cheaper form with the same guarantees, design argues it and waits for the user. The interval of the magnitude is the image of the dark-share interval under the monotone map in Requirement 22. It is a log10 value and does not lie in 0 to 1.
5. **Heartbeat device silence.** The usual interval of a device is the median of its last gaps, kept in a small fixed ring, and never below the cadence of its source. A device with fewer than four gaps has no known rhythm and is not counted in `n`. A device is silent once the time since its last report exceeds the margin times its usual interval. The margin is in the Detector_Settings, fixed before measuring, with the initial value 3. The heartbeat statistic of `reference/METHOD.md` stays exactly as written for the acceptance gate, and the Scoreboard compares both on the Iberian Event.
6. **A detector other than the nine pieces.** Closed by Decision 21: no other detector is added.
7. **False-alarm target.** The target is 1 false alarm per 10,000 Control_Zone hours. The reporting unit stays "per 1,000 zone-hours".
8. **Earlier-week controls.** Where the fixtures for an earlier week do not exist, the comparison is "not run". The folder and file names that the Validator looks for are fixed in Requirement 31. Revised by Decision 33: the RIPE Atlas earlier-week files are committed, so "not run" is no longer the normal state.
9. **Approved as written.** The tolerances, the hand measurements outside the gate (`iberia2025OtherWitnesses`), no magnitude without a population, the partial run ("not run" and "partial"), the Node benchmark as a labelled proxy, the JSON round trip of the engine state, and one committed settings file with a hash.
10. **Earlier-week RIPE Atlas files (confirmed).** The files are `fixtures/ripe-atlas/<event>/connections.minus<K>w.json.gz` and `fixtures/ripe-atlas/<event>/probes.minus<K>w.json.gz`, K = 1, 2, 3, mirroring the IODA convention. Both files of a pair are required (Requirement 31). Both files are now committed (Decision 33).
11. **An interval that excludes its own estimate.** The rule stays: the Dark_Share_Interval widens until it contains the estimate. The output carries a boolean field `intervalWidened` beside the interval, true when the widening happened. It is not a Fact. Requirement 15 fixes a hand-computed case with `Beta(0.01, 1)`.
12. **Identity properties.** Each recursion has its own identity property, in its own form (Requirement 27): the CUSUM, the Beta-Binomial update and the hidden Markov model, besides the Kalman filter. Superseded in part by Decisions 24 (the Beta-Binomial identity is non-strict), 25 (the CUSUM identity is exact) and 28 (the fusion is no longer a filter).
13. **Attribution weights.** Revised by Decision 27. A weight read by code from counts in `reference/` or `fixtures/`, with a Jeffreys prior, exists only for a yes-or-no observation with no baseline, which today is the routes observation. Where no reference case exists, the probability is one half. The reference set holds no internet-only Event today, so the internet-only side of every ratio is one half, and the Attribution carries a field `attributionCalibration` with the value `uncalibrated` while that holds. The field is not a Fact. "Routes intact or not" is one binary observation per Event, never one per Bin, so it cannot repeat as independent evidence. The design SHALL show with numbers whether routes alone can cross a threshold. The expectation is that they cannot, and then an Event seen only by internet witnesses stays `undetermined`. The thresholds are not chosen to force a result. There is no fourth answer.
14. **CPU budget.** The Node benchmark passes only under 5 ms median per zone update, to leave room for the 10 ms Worker budget, and the report keeps calling it a proxy (Requirement 1).
15. **Unchanged, recorded by design.** The minimum number of bins of a Same_Day_Baseline (Requirement 11.7) stays as written, and the design records it. Region codes stay as written in the Zone definition.
16. **Registry and settings details.** The `forecast` and `scheduled` signals of Red Eléctrica stay in the family `grid`, as in the current registry. The registry has no family for browser battery reports (sentinel). Requirement 19 covers them as soon as such a family is declared with feeds attribution = yes, and this spec declares none. The cadence floor of a heartbeat source is not in the registry. It is held per source in the Detector_Settings. The earlier sentence that design takes its value from `docs/SOURCES.md` is superseded by Decision 19.
17. **Settings table has no delay.** The rows of the settings table of Requirement 7.4 have no detection delay, because the table has no onset time. The Scoreboard reports the delay of those rows as "not defined". Confirmed.
18. **Same-day minimum.** The minimum number of bins of a Same_Day_Baseline is 4. Confirmed. It is the same number as the minimum number of gaps of a Known_Rhythm, so that the settings hold one small-sample floor.
19. **Cadence floors are measured.** The Cadence_Floor of each heartbeat source is measured from the committed fixtures by a script, written to the Detector_Settings together with the names of the fixture files it came from, and checked by a test that measures it again from the same files. No cadence floor is read from the prose of `docs/SOURCES.md`. This supersedes the cadence sentence of Decision 16 and the figures 150 s and 120 s of the first design.
20. **Two readings confirmed.** Inside a block, the families with devices expected share the whole weight and the families without get zero weight, and WHEN no family of the block has devices expected they share it equally (Requirement 18.5). In live operation, the Routes_Observation is the latest available ratio, re-used and never added twice (Requirement 19.6).
21. **No other detector.** Shiryaev–Roberts, Page–Hinkley, Bayesian online changepoint detection, Viterbi and a burst automaton are not added, and the design does not need to argue them again. Decision 6 is closed.
22. **Device evidence is on top of the baseline.** Under an outage a device is silent with probability `p0 + d (1 - p0)`, with `d` uniform between 0 and 1. The probability of `k` silent of `n` is `(1 - I(p0; k + 1, n - k + 1)) / ((n + 1)(1 - p0))`, `I` being the regularised incomplete beta function that also gives the interval of Requirement 15. The Evidence is the natural logarithm of that probability divided by `Binomial(k; n, p0)`. The baseline silence rate `p0` is the Jeffreys estimate `(silent + 0.5) / (devices + 1)`, with both counts summed over the baseline bins, and has no clamp and no epsilon. Hand checks, recomputed by hand: 0 silent of 10 at `p0 = 0.3` gives exactly `-ln 11 = -2.398`; 4 silent of 10 at `p0 = 0.1` gives `2.200`, with the upper tail `I(0.1; 5, 7)` equal to `0.00275`. For fixed `n` and `p0`, the Evidence never falls when `k` rises. For `k = 0` the Evidence is `-ln(n + 1)` for every `p0`. This supersedes the formula `ln(1 / (n + 1)) - ln Binomial(k; n, p0)` and the cap on the Evidence of a small `n` of the first version (Requirement 13). The property "multiplying `n` and `k` by one factor never lowers P(outage)" of the first version is withdrawn, because it is false: at `p0 = 0.1` the Evidence of 11 silent of 100 is `-2.758` and that of 22 silent of 200 is `-3.007`, so scaling lowers it even above the baseline.
23. **Level evidence is in units of the baseline spread.** The level filter runs on the deviation of the value from the baseline median, divided by the baseline spread, so that one pair of noise settings serves megawatts and prefix counts alike. WHEN the baseline spread is zero, the Family gives no Evidence for that Bin and is listed as "no spread". The drop under the outage hypothesis has an unknown size, uniform between 0 and a scale `D` of the settings (`levelDropScale`, Decision 36; it shapes the outage hypothesis and does not cap the Evidence). For a standardised innovation `z` the Evidence is `z² / 2 + ln(√(2π) / D) + ln(Φ(z + D) - Φ(z))`. Hand checks with `D = 10`: `z = 0` gives `-2.077`, `z = -4` gives `6.616`, `z = +4` gives `-3.744`. The difference of the two Φ values is computed without cancellation in both tails. The Evidence never rises when the value rises, and a rise is evidence against an outage. An innovation beyond the gate of the settings does not correct the filter. It only predicts. Design shows the trace of a drop that lasts ten bins. A missing value adds no Evidence, as before. This supersedes the drop parameters `levelDropMean` and `levelDropSpread` of the first design. The gate sentence is revised by Decision 35: it holds only while no Episode is open, and while one is open the filter is frozen.
24. **Dark share per family without accumulation.** The accumulation with the forgetting factor `0.98` is replaced. Requirements: the two Beta parameters never add up to more than `n + 1`; the Jeffreys prior is not forgotten; 0 silent of 3, repeated 100 times, still gives mean 0.125 and standard deviation 0.148; after a step from nobody silent to everybody silent the mean is above one half within three bins; the memory of earlier bins is cut when an Episode opens or closes. Design chooses the form and shows that the four constraints hold together. The Beta-Binomial identity property becomes non-strict: the mean may stay where it is. Proportional rescaling of the pseudo-counts to the cap is not a valid form, because it makes 0 of 3 repeated fall below 0.125.
25. **Onset without drift.** The CUSUM has no drift term. Constant Evidence `e` grows the sum by exactly `e` per bin, until the cap. Inside a block the family sums combine as the same weighted mean as in the hidden Markov model, and the Onset_Statistic is the sum over blocks. Each family CUSUM is capped at twice the onset threshold, so that it can come back down. This supersedes `cusumDrift` and the drift-adjusted growth property of the first design.
26. **P(outage) has two states.** The hidden Markov model has the states normal and outage. The transition probabilities follow from two settings: outages per zone and year (initial value 1) and the expected length of an outage in hours (initial value 6). With 5-minute bins and a year of 365.25 days this gives `1 / 105,192` per bin into outage and `1 / 72` per bin out, and a resting probability of outage of `72 / 105,264 = 0.00068`, about 0.0007. The likelihood ratio of the two states is exactly `exp(E)` for the zone Evidence `E`. No emission weight is typed. "Recovering" is a label, not a state. The third state, the three-by-three matrix, `hmmOutageWeight` and `hmmRecoveringWeight` of the first version are removed.
27. **Attribution weights come from the grid itself.** For the Families `grid` and `grid-frequency` the weight of a Bin is that Family's own level Evidence of Requirement 14, drop against normal, because under "internet only" the grid is normal. A weight from counts with a Jeffreys prior, or one half where no reference case exists, remains only for a yes-or-no observation with no baseline: the routes, and a browser battery change. The test starts at zero when an Episode opens. Bound and stability: the test stops at its first crossing of a threshold, the answer of an Episode is then fixed until the Episode closes, and a late observation can change it only through the replay of Requirement 16. A Bin with no usable grid value adds zero. The `routesIntactThreshold` of 0.90 was chosen after the fifteen routing ratios of the reference set were seen. It is kept, and `docs/METHOD.md` says so. This revises Decision 13.
28. **Fused dark share has no memory.** It combines the Family estimates of one Bin and nothing else. Inside a block the weights are proportional to the inverse variance and add up to one. Across independent blocks information adds. `fusionCovarianceIntersectionWeight`, `fusionProcessNoiseBump` and every "process noise raised on a transition" are removed. The memory over time is in the dark share per Family and nowhere else.
29. **Levels without a detection threshold.** `detectionThreshold` is removed. Watch is the upward crossing of the threshold of the Onset_Statistic. Confirmed needs, in addition, at least two independent blocks that each stand above the Block_Threshold `ln(1 / blockErrorRate)`, with `blockErrorRate` in the settings (initial value 0.05, which gives 3.0).
30. **Hindsight without the smoother.** The Rauch–Tung–Striebel pass is left out of this spec. The hindsight curve is the same computation run again once every late observation is in, labelled as hindsight, and it never replaces what was published in real time.
31. **Every setting has a kind.** Each number of the settings file is one of three kinds: derived from a stated target, measured from committed data, or a stated assumption with its meaning in one sentence. The Detector_Settings and `docs/METHOD.md` say which, and the assumptions are listed together (Requirement 35).
32. **Episode lifecycle.** The words "event is open" of `science.md` become the Episode of Requirement 36. Confirmed by the user (Decision 40), with the added closing rule of Decision 40.
33. **Earlier-week RIPE Atlas fixtures are committed.** `fixtures/ripe-atlas/<event>/connections.minus<K>w.json.gz` and `probes.minus<K>w.json.gz` exist for every Event and K = 1, 2, 3, and `reference/earlier-weeks.json` holds their reference figures. The Reference_Statistics reproduce those figures as part of the acceptance gate, counts exactly and ratios within 0.02 (Requirements 31 and 38). Its zones are every country with at least 10 Connected probes in the probe archive of that day, the Affected_Zones of the Event included, so they are not the Control_Zones of Requirement 7. They are Earlier_Week_Control_Zones, and the Scoreboard keeps the two kinds apart. This revises Decisions 8 and 10.
34. **The scaling property is withdrawn.** No requirement asks that multiplying `n` and `k` by one factor leaves P(outage) unchanged or never lowers it. Decision 22 withdrew it, and this decision records that no criterion of this document still states it.
35. **Level filter gate and freeze.** WHILE an Episode is open in the Zone, the level filter of every Level_Family of that Zone is frozen: it neither corrects nor predicts, so its variance does not grow. WHILE no Episode is open, the gate works as designed (an innovation beyond the gate only predicts), and a level that stays beyond the gate is learnt again once the variance of the filter has grown enough (Decision 53), which is right for a change that is not an outage. Design gives both traces by hand: a drop of ten Bins with an Episode open (frozen), and a step that persists with no Episode open (re-learnt). This revises the gate sentence of Decision 23.
36. **Drop scale, not maximum drop.** `levelMaxDrop` and the Glossary term Maximum_Drop are renamed `levelDropScale` and Drop_Scale everywhere. The setting `D` shapes the likelihood of the outage hypothesis (the drop is uniform between 0 and `D` in Baseline_Spread units). It does not cap the Evidence: the Evidence of a Bin grows without bound as `|z|` grows.
37. **When attribution evidence is added.** The Evidence of a demand series is added to the sequential test in every Bin where the drop persists, so it adds Bin by Bin. The Routes_Observation counts once per Episode (Requirement 19.6 and 19.14).
38. **Baseline slot.** The slot of the week for a Baseline is one hour by default. A Family may declare a shorter slot in the Witness_Registry with the field `baselineSlot`. Only the radio Family does, with five minutes. Requirement 30 adds the field and Requirement 43 fixes what design must say about the numbers stored.
39. **Rewordings accepted.** (a) The late-data snapshot is kept per Zone (Requirement 16.1). (b) The Family_Dark_Share is a windowed Jeffreys posterior (Requirement 15.1). (c) The Same_Day_Baseline of the probe statistic stops before the Bin being judged (Glossary). (d) `p0` is pooled per Family and Zone over its baseline bins (Requirement 13.15).
40. **Episode lifecycle confirmed, with a quiet-close rule.** An Episode opens at the first `watch`. It closes when P_Outage falls below one half after having reached one half. A new Episode in the same Zone needs the Onset_Statistic below the Onset_Threshold first. An Episode whose P_Outage never reached one half closes when the Onset_Statistic has stayed below the Onset_Threshold for `episodeQuietBins` Bins, with the initial value 3, a stated assumption (Requirement 36). Decision 32 is closed as confirmed.
41. **Attribution is absorbing.** At the first crossing of a threshold, the test statistic itself is frozen at that threshold, and so is the answer, until the Episode closes. A late observation inside the Late_Window can still change both through the replay of Requirement 16.
42. **Which grid signals give evidence.** Only demand series give evidence, for detection and for attribution: `Load` of energy-charts and `real` of Red Eléctrica. Generation by fuel (`Nuclear`, `Solar`, `Wind onshore`, `Fossil gas`) is shown and not weighed. The registry marks the signals that give evidence with a per-signal flag (Requirement 30). Where a Zone has two demand series they have equal weights inside the block.
43. **Frequency is two-sided and feeds attribution only.** The frequency Evidence is symmetric in the sign of the deviation, because a grid that loses load or generation moves the frequency either way. It feeds the sequential test of attribution and never detection. The registry declares for each frequency series the Zones that it serves, which are the Zones of its synchronous area (Requirement 42).
44. **Dilution inside a block is accepted.** Inside a Block the Evidence is the weighted mean of Requirement 18.4 as designed, so a Family that sees nothing dilutes a Family that sees a lot. This is a known cost of not counting correlated witnesses twice. `docs/METHOD.md` says so.
45. **Calibration and measurement never share windows.** The onset-threshold calibration factor is calibrated on the Earlier_Week_Control windows of weeks 2 and 3. False alarms are reported on the Event windows and on the Earlier_Week_Control windows of week 1. The Scoreboard prints both lists of windows (Requirement 47). The calibration multiplier stays.
46. **Design choices stated as assumptions.** The following are `assumption` settings, each with its one-sentence meaning in the Detector_Settings: the variance rule of the fusion inside a Block, `(Σ wᵢ σᵢ)²`; the window of the Family_Dark_Share, `M = 5` Bins; the parameter `q = 0.5` of that estimate (design states in its sentence what `q` is); the Innovation_Gate, 4; the Drop_Scale `D`, 10; the Late_Window `L`, 12 Bins; the Fleet_Drift half-life, 4 weeks; `episodeQuietBins`, 3; and the disagreement threshold, 0.25, which is not measured. The disagreement threshold is an assumption and not a measured value, and the settings file says so.
47. **A second witness in the controls.** IODA holds one multi-country response per window, `controls.json` and `controls.minus<K>w.json`, with every country that has at least 10 Connected probes in the RIPE Atlas probe file of the same window. A control Zone with RIPE Atlas and IODA data has two independent Blocks and can reach `confirmed` (Requirement 39).
48. **Honest scoreboard for the controls.** The Scoreboard counts Control_Zone hours by the number of independent Blocks with data and separately those with a grid witness, reports false alarms by Level and kind, and lists every `confirmed` in a control Zone (Requirement 40). It has a top-level `headline` object that the scoreboard tool of `mcp/outage-lab` returns as it is.
49. **The compare tool and engine purity.** `mcp/outage-lab` expects `engineStatisticsFor(eventId, statistic)` as a synchronous lookup with no data argument. The Engine stays pure: the export reads a generated data module that `npm run validate` writes from figures that the Reference_Statistics computed. The Engine does not read fixtures (Requirement 41).
50. **Look at real data first.** While implementing each statistic, the agent uses the `window`, `target` and `compare` tools of `mcp/outage-lab`, and each task report names the calls and what they showed (Requirement 44).
51. **More grid fixtures need no code change.** Grid fixtures of other Events with the names used for Iberia are found by name. An Event with no grid witness keeps the kind `undetermined`, and the Scoreboard says how many Events have one (Requirement 45).
52. **Scratch files.** Scratch files live only in `.cache/`. The files `a.mjs` and `t1.mjs` in the repository root are deleted by a task (Requirement 46).
53. **No `gateRelearnBins`.** The setting is removed. With no Episode open, a gated level filter only predicts, its variance grows, and it corrects again at the first Bin `m ≥ 2 (Δ / g)² - 1` (Bin 17 for `Δ = 12` and `g = 4`), as `design.md` shows. Requirements 14.16, 14.17 and 25.14 are reworded, Requirement 25.17 lists the name among the removed settings, and Decisions 35 and 46 no longer name it. This revises Decisions 35 and 46.
54. **Three lab tests change.** Besides the two tests of `server.test.ts`, the first test of the group "compare with the real repository" in `mcp/outage-lab/src/compare-tool.test.ts` (around line 64) expects `not-built-yet` and breaks once the export exists. It keeps that state under test with a module mock of `@flatline/engine` (`vi.doMock`). Requirements 41.12 and 41.13 name it. This revises Decision 49 in that the lab changes only these tests.
55. **The IODA adapter is unchanged.** It parses the series, and the Validator (`scripts/validate/ioda-controls.ts`) selects the country by `entityCode` (Requirement 39.2). This spec changes nothing in the adapters package except the registry.
56. **The gate is `npm run validate`.** The `compare` tool of the lab applies the 0.02 tolerance to every numeric value that is not a count, while Requirement 10.3 requires equality for seconds, hertz, megawatts and timestamps. The Validator is therefore the gate and the lab is a fast check that may be looser (Requirement 41.14).
57. **Scoreboard and lab agree where values are equal.** Wherever the Engine value equals the reference value, `compare` and the Validator give the same pass or fail (Requirement 41.15).
58. **Tests run against the engine source, never against a build.** Vitest resolves `@flatline/engine` to `packages/engine/src/index.ts`, so no test depends on `packages/engine/dist` or can run against a stale build. The lab server, which Node runs outside Vitest, needs the built Engine, so its start script (`npm run mcp`) builds the Engine first (Requirement 41.16).

59. **Exact upper limit, not `3 / N`.** The 95 % bound of Requirements 26.8, 26.22 and 40.6 is the exact one-sided Poisson limit: 2.996 / N for no alarm, 4.744 / N for one and 6.296 / N for two, computed in `scripts/validate/poisson.ts`. `3 / N` was its rounded form for zero alarms and said nothing when an alarm was seen. The ablation of Requirement 26.12 is a list of pieces passed to the same `updateZone`, not a second detector.

## Glossary

- **Engine**: The workspace package `packages/engine` (`@flatline/engine`). All of its functions are pure.
- **Reference_Statistics**: The pure functions of the Engine that compute the statistics of `reference/METHOD.md` from plain data of types declared by the Engine.
- **Validator**: The script behind `npm run validate`, located in `scripts/validate`. It wires adapter output to the Engine input types.
- **Scoreboard**: The pair of generated files `validation/scoreboard.json` and `validation/SCOREBOARD.md`.
- **Reference_Targets**: The files `reference/expected.json` and `reference/iberia-witnesses.json`.
- **Event**: One of the 13 entries of `reference/events.json`.
- **Episode**: The period during which the Engine holds an outage open for a Zone, as defined in Requirement 36. It is the "event" of `science.md`, and it is kept apart from an Event of the reference set.
- **Assumed_Onset**: `assumedOnsetUtc` of an Event. It is used to reproduce the Reference_Targets.
- **Verified_Onset**: `verifiedOnsetUtc` of an Event in `reference/onsets-verified.json`. It is used to report detection delay.
- **Event_Window**: The interval `[onset - 5 h, onset + 3 h)` of an Event.
- **Affected_Zone**: A country listed for an Event in `reference/events.json`.
- **Control_Zone**: For an Event, a country that is not listed for it and has at least 10 connected probes.
- **Control_Zone_Hours**: The count of Control_Zones and Earlier_Week_Control_Zones used for false alarms, each multiplied by the 8 hours of its window. It is the denominator of the false-alarm rate. Zones used only for calibration are not counted in it (Requirement 47).
- **Earlier_Week_Control_Zone**: For an Event and a K in 1, 2, 3, every country with at least 10 probes with status Connected in the probe archive of the earlier-week window of K weeks before, including the Affected_Zones of the Event. It is a Zone-window with no known outage, and nobody looked up what happened in it.
- **Calibration_Windows**: The Earlier_Week_Control windows of weeks 2 and 3, used only to calibrate the Onset_Threshold factor.
- **Measurement_Windows**: The Event windows and the Earlier_Week_Control windows of week 1, used to report detection and false alarms.
- **Baseline_Slot**: The part of the week that one Baseline value covers. It is one hour unless the Witness_Registry declares a shorter `baselineSlot` for the Family.
- **Evidence_Signal**: A signal that the Witness_Registry marks as giving evidence. The `Load` and `real` demand series are Evidence_Signals. Generation by fuel is not.
- **Frozen_Filter**: A level filter of a Zone while an Episode is open in that Zone: it neither corrects nor predicts, and its variance does not grow.
- **Headline**: The top-level object `headline` of `validation/scoreboard.json` with the few figures a person reads first (Requirement 40).
- **Engine_Statistics_Table**: The generated data module of the Engine that `npm run validate` writes and from which `engineStatisticsFor` answers (Requirement 41).
- **Alert**: The output flag that the Engine sets to true only when a Zone reaches Level `confirmed`, and to false otherwise.
- **Stale**: The state of a Witness whose newest Observation at the Bin being scored is older than its `maxAgeSeconds`.
- **Unreachable**: The state of a Witness that the caller reports as unreachable for a Bin, kept apart from Stale and from a Witness that reported silence.
- **Zone**: A country as an ISO 3166-1 alpha-2 code. The types also allow a Region_Zone for later sub-country cells, written as the country code, a hyphen and the region's own code exactly as its source publishes it, per `.kiro/steering/tech.md`.
- **Witness**: A population of devices, or a signal, tied to a Zone.
- **Family**: A group of signals of the Witness_Registry whose evidence is computed together. Its id is the `family` value of the registry.
- **Block**: A group of Families whose measurement errors are correlated because they share measurement infrastructure or the same underlying data. Each Family declares exactly one Block.
- **Detecting_Family**: A Family declared with detects = yes. Only Detecting_Families feed Evidence, the CUSUM, the hidden Markov model, the Dark_Share and the Levels.
- **Attribution_Family**: A Family declared with feeds attribution = yes. Only Attribution_Families feed the sequential test.
- **Internet_Dependent_Family**: A Family whose signal exists only while its devices have connectivity. Each Internet_Dependent_Family is declared with feeds attribution = no.
- **Witness_Descriptor**: Plain data given to the Engine for each Family: its Family id, its Block id, its detects flag, its feeds-attribution flag, its source ids, its maximum age in seconds and its credit line.
- **Bin**: A time interval of 5 minutes aligned to UTC epoch seconds divisible by 300. It is the time step of the Detector.
- **Observation**: For one Witness, Zone and Bin, either `n` devices expected and `k` silent, or a level value.
- **Device_Family**: A Family whose Observation is `k` silent of `n` expected devices.
- **Level_Family**: A Family whose Observation is a number per Bin, compared with its baseline.
- **Silent_Device**: For a device Witness, a device with a down event in the Bin. For a heartbeat Witness, a device whose time since its last report exceeds the Silence_Margin times its Usual_Interval.
- **Gap_Ring**: The fixed-size list of the last gaps between consecutive reports of one heartbeat device. Its size is in the Detector_Settings.
- **Usual_Interval**: For a heartbeat device, the larger of the median of its Gap_Ring and the Cadence_Floor of its source.
- **Cadence_Floor**: The reporting cadence of a heartbeat source in seconds, measured from committed fixtures (Requirement 37) and held per source in the Detector_Settings.
- **Known_Rhythm**: The state of a heartbeat device whose Gap_Ring holds at least the minimum number of gaps. The minimum is 4 and lives in the Detector_Settings.
- **Silence_Margin**: The factor of the Detector_Settings, with the initial value 3, that multiplies the Usual_Interval.
- **Baseline**: The expected value of a Family in a Zone, as a median and a spread, taken either by hour of week (Hour_Of_Week_Baseline) or from the same-day window (Same_Day_Baseline).
- **Baseline_Spread**: The spread of a Baseline, `1.4826` times the median absolute deviation (MAD), widened where fewer than 8 weeks exist.
- **Hour_Of_Week_Baseline**: The median and the median absolute deviation (MAD) of the values of the same hour of week over the earlier weeks that exist, up to 8. It needs at least two earlier weeks.
- **Same_Day_Baseline**: The baseline taken from the window that `reference/METHOD.md` uses for the statistic of that Family: `[onset - 5 h, onset - 30 min)` for the observatory, routing and grid statistics, `[onset - 60 min, onset)` for the heartbeat statistic, and the 20-minute counts of the Event_Window up to the end of the Bin before the Bin being judged for the probe statistic.
- **Baseline_Kind**: One of `hour_of_week` or `same_day`. It is reported together with the number of earlier weeks behind the Baseline.
- **Baseline_Silence_Rate**: The rate `p0` at which one device of a Family and Zone is silent under normal conditions, `(silent + 0.5) / (devices + 1)` with both counts pooled over all baseline bins of that Family and Zone.
- **Level_Deviation**: For a Level_Family and Bin, the value minus the Baseline median, divided by the Baseline_Spread.
- **Drop_Scale**: The setting `levelDropScale`, written `D`, in Baseline_Spread units. The drop of the outage hypothesis of a Level_Family is uniform between 0 and `D`. It shapes the likelihood and does not cap the Evidence.
- **Innovation_Gate**: The setting beyond which a standardised innovation does not correct the level filter.
- **Fleet_Drift**: The exponentially weighted moving average of the size of a Family between weeks.
- **Evidence**: The log-likelihood ratio, in natural logarithms, of "outage" against "normal" for one Detecting_Family and Bin.
- **Dark_Share**: The share of the Witnesses of a Zone that are dark, as a number from 0 to 1. Its unit is "share of witnesses dark", never a share or count of customers.
- **Family_Dark_Share**: The windowed Jeffreys posterior mean and variance of the Dark_Share of one Device_Family, from the Beta-Binomial counts of the last `M` Bins and the Jeffreys prior `Beta(0.5, 0.5)`.
- **Fused_Dark_Share**: The estimate of the Dark_Share of a Zone that combines the Family_Dark_Share figures of one Bin, with no memory of its own.
- **Disagreement**: A difference between the Family_Dark_Share of two Detecting_Families of the same Zone and Bin that is larger than the disagreement threshold of the Detector_Settings.
- **Dark_Share_Interval**: The 90 % interval of a Family_Dark_Share or of the Fused_Dark_Share, from the 5th to the 95th percentile of the Beta_Match of its mean and variance, widened if needed to contain the estimate.
- **Beta_Match**: The Beta distribution with the same mean and variance as an estimate. It exists when the mean lies in the open interval 0 to 1 and the variance is above 0 and below `mean × (1 - mean)`.
- **Interval_Widened_Flag**: The boolean field `intervalWidened` of an interval output. It is true when the interval was widened to contain its estimate. It is not a Fact.
- **Attribution_Calibration**: The field `attributionCalibration` of an Attribution output, with the value `calibrated` or `uncalibrated`. It is not a Fact.
- **Routes_Observation**: The binary observation, one per Episode and Zone, that routes stayed intact (`intact`) or did not (`not_intact`), decided by a threshold of the Detector_Settings.
- **Attribution_Weight**: The log-likelihood ratio that one observation adds to the sequential test. For a grid or frequency Family it is the Evidence of that Family. For a yes-or-no observation with no baseline it is computed from counts with a Jeffreys prior.
- **Late_Window**: The last `L` Bins kept per Zone for every Family of the Zone, with one copy of the state of the Zone at the start of that window.
- **Provisional**: The label of any output that falls inside the Late_Window.
- **Block_Statistic**: For one Block, the weighted mean of the CUSUM values of its Detecting_Families, with the weights of Requirement 18.4 and 18.5.
- **Onset_Statistic**: The sum over Blocks of the Block_Statistic.
- **Onset_Threshold**: `ln(bins per day × zones ÷ false alarms allowed per day)`, raised by the calibration factor of the Detector_Settings.
- **Block_Error_Rate**: The setting `blockErrorRate`, the error rate accepted for one Block standing above its threshold.
- **Block_Threshold**: `ln(1 ÷ Block_Error_Rate)`.
- **P_Outage**: The forward probability of the state "outage" of the two-state model (normal, outage). It is a point value and carries no interval.
- **Recovering_Label**: The label "recovering" of an open Episode whose Fused_Dark_Share has fallen below half of its peak since the Episode opened. It is not a state of the hidden Markov model.
- **Attribution**: One of `electrical`, `internet_disruption` or `undetermined`, from the sequential probability ratio test. It is also called the kind.
- **Level**: One of `none`, `watch` or `confirmed`.
- **Kind_Label**: The text that the Engine gives for a result at Level `confirmed`: "power outage" for `electrical`, "internet disruption" for `internet_disruption`, and "disruption, cause undetermined" for `undetermined`.
- **Magnitude**: log10 of the person-hours affected, with an interval and a calibration label.
- **Hindsight_Curve**: The same computation as the real-time series, run again once every late observation of a closed Episode is in, and labelled "hindsight".
- **Fact**: `{ value, unit, sourceId, observedAt, retrievedAt, certainty }` as defined in `.kiro/steering/data-truth.md`. `certainty` is `official`, `measured`, `inferred` or `reference`. A Fact holds exactly these six fields; the Level, the Alert flag, the kind, the Baseline_Kind and the Provisional flag are not Facts and sit beside them in the Zone_Result.
- **Zone_Result**: The record that the Engine returns for one Zone and one Bin: its Facts, its Level, its Alert flag, its kind, its Provisional flags, and its Baseline_Kind with the number of weeks behind it.
- **Detector_Settings**: The single committed file that holds every fixed number of the Detector. Each number carries its Setting_Kind.
- **Setting_Kind**: One of `derived` (from a stated target), `measured` (from committed data) or `assumption` (a stated assumption with its meaning in one sentence).
- **False_Alarm_Target**: At most 1 false alarm per 10,000 Control_Zone hours. It is an initial value written in the Detector_Settings before any measurement. The reporting unit is "per 1,000 Control_Zone hours".
- **Ablation**: A run of the Detector with one of the nine pieces replaced by its neutral version.
- **Earlier_Week_Control**: A control run on the same Zone and the same hours one, two or three weeks before an Event_Window.
- **Property_Test**: A fast-check test in a file named `*.property.test.ts` next to the code it tests.
- **Outage_Lab**: The MCP server `mcp/outage-lab`, with the tools `window`, `target`, `compare`, `scoreboard`, `list_events` and `list_witnesses`, that gives the implementing agent real data windows and the reference targets.
- **Task_Report**: The report that closes each task of this spec's task list. It names the files changed, the tests run and, for the tasks of Requirement 44, the Outage_Lab calls made.

## Requirements

### Requirement 1: Engine purity and portability

**User Story:** As a maintainer, I want the engine to be pure and dependency-free, so that it runs unchanged in Node, in a Cloudflare Worker and in the browser.

#### Acceptance Criteria

1. THE Engine SHALL contain no network call, no file system access, no read of the clock and no random number source.
2. THE Engine SHALL receive every time value and every datum as an argument.
3. THE Engine SHALL contain no import from `packages/adapters`, `apps/`, `scripts/` or any Node-only module.
4. THE Engine SHALL declare no runtime dependency in its `package.json`.
5. THE Engine SHALL compile under TypeScript `strict`.
6. WHEN one zone update (one Zone, one Bin, all Families of that Zone) runs on the reference benchmark input, THE Engine SHALL use a median CPU time under 5 ms per update, to leave room for the 10 ms Worker budget, measured in Node by a benchmark script that the Validator reports and labels as a Node proxy for the Worker budget, not as a Worker measurement.
7. THE Engine SHALL use only numbers, strings, arrays and plain objects in its inputs, outputs and state.
8. IF an input value is not finite where a finite number is required, THEN THE Engine SHALL return a typed error value and SHALL throw no exception.
9. THE Reference_Statistics SHALL accept only input types that the Engine declares structurally, so that no adapter type is imported.

### Requirement 2: Facts as the output contract

**User Story:** As a reader of any output, I want every number to carry its source, time and certainty, so that no figure appears bare.

#### Acceptance Criteria

1. THE Engine SHALL return every output number as a Fact.
2. THE Engine SHALL set `certainty` to `measured` for a count taken directly from a Witness and to `inferred` for P_Outage, Dark_Share, Magnitude and every other figure that the Engine produces from Witnesses.
3. THE Engine SHALL set `certainty` to `reference` only for a figure that the caller passes in as taken from `reference/`.
4. THE Engine SHALL set `sourceId` to the ids of the Witnesses whose data contributed to the figure, and SHALL list them in ascending order.
5. THE Engine SHALL set `observedAt` to the Bin start time of the figure, and SHALL take `retrievedAt` from an argument.
6. THE Engine SHALL give each Fact a unit from a closed set that includes `probability`, `share`, `count`, `log10 person-hours`, `hertz`, `megawatts`, `seconds` and `ratio`.
7. THE Engine SHALL include in every zone result the credit line of each contributing Witness, exactly as the Witness_Descriptor holds it.
8. WHERE an output figure falls inside the Late_Window, THE Engine SHALL mark its Fact as Provisional.
9. THE Engine SHALL return the lower and upper bound of a Dark_Share_Interval or of a Magnitude interval each as a Fact of the same unit as the estimate.
10. THE Engine SHALL return P_Outage as one Fact with no lower or upper bound.

### Requirement 3: Statistics functions

**User Story:** As a developer, I want the few statistics functions that the engine needs written and tested in the engine, so that no dependency is required.

#### Acceptance Criteria

1. THE Engine SHALL provide functions for the median, the median absolute deviation, the natural logarithm of the binomial probability mass, the natural logarithm of the Beta function, the regularised incomplete beta function, the mean and variance of a Beta distribution, the Beta_Match of a mean and a variance, the quantile of a Beta distribution, and the standard normal distribution function.
2. WHEN the median receives an even number of values, THE Engine SHALL return the mean of the two central values.
3. THE Engine SHALL compute the logarithm of the binomial probability mass without overflow for `n` up to 100,000.
4. WHEN a statistics function receives an empty list, THE Engine SHALL return an explicit absent value and SHALL not return zero.
5. THE Engine SHALL test each statistics function against at least two known values that are written in the test as literals.
6. IF the mean and variance given to the Beta_Match fit no Beta distribution, THEN THE Engine SHALL return an explicit "no fit" value.
7. THE Engine SHALL provide the difference `Φ(z + D) - Φ(z)` of the standard normal distribution function without cancellation in either tail, so that for `z = 4` and `D = 10` it equals the upper tail of 4, `3.167 × 10⁻⁵`, to a relative error below `10⁻⁴`, and for `z = -4` and `D = 10` it equals `0.99997` to five decimals.
8. THE Engine SHALL test the regularised incomplete beta function against the literals `I(0.3; 1, 11) = 1 - 0.7¹¹` and `I(0.1; 5, 7) = 0.00275` to three significant figures.

### Requirement 4: Probe statistic

**User Story:** As a validator, I want the RIPE Atlas probe statistic computed as `reference/METHOD.md` describes, so that the engine reproduces the reference counts.

#### Acceptance Criteria

1. WHEN a device witness, a zone and an onset are given, THE Reference_Statistics SHALL generate the 93 windows of 20 minutes that start at `onset - 5 h` and advance in steps of 5 minutes while `s + 1200 <= onset + 3 h`.
2. THE Reference_Statistics SHALL compute `probesConnected` as the Population count of the zone.
3. THE Reference_Statistics SHALL count, for each window, the distinct devices with a down event in `[s, s + 1200)`, so that a device with several down events in one window counts once.
4. THE Reference_Statistics SHALL count, for each window, the distinct non-null `asn` values among those down events, and SHALL return that count as `operatorsInPeak`.
5. THE Reference_Statistics SHALL select the window with the largest count, and WHEN two windows have the same largest count, THE Reference_Statistics SHALL select the later one.
6. THE Reference_Statistics SHALL return `peakDisconnected20min`, `peakWindowStartUtc`, `operatorsInPeak`, `peakShare` rounded to three decimals, and `baselineMedian20min`.
7. IF `probesConnected` is zero, THEN THE Reference_Statistics SHALL return `peakShare` as null.
8. THE Reference_Statistics SHALL compute `baselineMedian20min` as the median of the counts of windows with indices 0, 4, 8 and so on.

### Requirement 5: Observatory statistic

**User Story:** As a validator, I want the IODA observatory ratios computed as the method describes, so that the engine reproduces the reference ratios for the event and for the three earlier weeks.

#### Acceptance Criteria

1. WHEN a level witness and an onset are given, THE Reference_Statistics SHALL compute, for each regular series with numeric values, `index(t) = max(0, floor((t - from) / step))`.
2. THE Reference_Statistics SHALL form `pre` from the series values between `index(onset - 5 h)` and `index(onset - 30 min)` and `post` from the values between `index(onset - 30 min)` and `index(onset + 3 h)`, with nulls removed.
3. WHEN `pre` and `post` are both non-empty and the median of `pre` is not zero, THE Reference_Statistics SHALL return `min(post) / median(pre)` rounded to three decimals for the signal of that series.
4. IF `pre` or `post` is empty, or the median of `pre` is zero, THEN THE Reference_Statistics SHALL return null for that signal.
5. WHEN the files of the earlier weeks are given, THE Reference_Statistics SHALL compute the same statistic for each of the weeks 1, 2 and 3 with the onset reduced by `K × 7 days`.

### Requirement 6: Routing statistic

**User Story:** As a validator, I want the RIPEstat routing ratios computed as the method describes, so that the "routes intact" half of the attribution signature is reproduced.

#### Acceptance Criteria

1. WHEN an irregular series and an onset are given, THE Reference_Statistics SHALL form `pre` from the non-null points in `[onset - 5 h, onset - 30 min)` and `post` from the non-null points in `[onset - 30 min, onset + 3 h)`.
2. THE Reference_Statistics SHALL return `min(post) / median(pre)` rounded to three decimals.
3. IF `pre` or `post` is empty, THEN THE Reference_Statistics SHALL return null.
4. THE Reference_Statistics SHALL return the result for `v4_prefixes_ris` as `v4Prefixes` and for `asns_ris` as `originNetworks`.

### Requirement 7: Control statistic and settings table

**User Story:** As a validator, I want the control quantiles and the settings table computed from unaffected countries, so that the false-alarm side of the reference is reproduced.

#### Acceptance Criteria

1. THE Reference_Statistics SHALL treat as a Control_Zone of an Event every country that is not listed for the Event and has at least 10 connected probes, and SHALL compute its peak share with the probe statistic over the same window.
2. THE Reference_Statistics SHALL count `windows` as the number of Control_Zones over all Events and SHALL set `zoneHours` to `windows × 8`.
3. THE Reference_Statistics SHALL compute `p50`, `p90`, `p99` and `max` of the sorted peak shares `x` of length `n` as `x[floor(n / 2)]`, `x[floor(0.9 n)]`, `x[floor(0.99 n)]` and `x[n - 1]`, each rounded to three decimals.
4. THE Reference_Statistics SHALL compute the settings table for every `minShare` in 0.05, 0.10, 0.20 and 0.30 and every pair `(minProbes, minOperators)` in (3, 2) and (5, 3).
5. THE Reference_Statistics SHALL list in `detected`, sorted by country code, the Affected_Zones with `peakShare >= minShare`, `peakDisconnected20min >= minProbes` and `operatorsInPeak >= minOperators`.
6. THE Reference_Statistics SHALL count in `falseAlarms` the Control_Zones that meet the same three conditions.

### Requirement 8: Heartbeat statistic

**User Story:** As a validator, I want the air-sensor and radio-receiver statistic computed as the method describes, so that silence is counted from missing reports and never from a down event.

#### Acceptance Criteria

1. WHEN a heartbeat witness and an onset are given, THE Reference_Statistics SHALL compute for each zone `devices`, the number of devices of the zone.
2. THE Reference_Statistics SHALL compute `reportingBefore` as the number of devices with at least one report in `[onset - 60 min, onset)`.
3. THE Reference_Statistics SHALL compute `reportingAfter` as the number of those devices with at least one report in `[onset + 30 min, onset + 90 min)`.
4. THE Reference_Statistics SHALL compute `silentShare` as `1 - reportingAfter / reportingBefore` rounded to three decimals.
5. IF `reportingBefore` is zero, THEN THE Reference_Statistics SHALL return `silentShare` as null.
6. THE Reference_Statistics SHALL compute `medianLastReportOffsetSeconds` as the median, over the devices counted in `reportingBefore` and not in `reportingAfter`, of `lastReport - onset`, where `lastReport` is the last report of the device before `onset + 30 min`.
7. IF no device is counted in `reportingBefore` and not in `reportingAfter`, THEN THE Reference_Statistics SHALL return `medianLastReportOffsetSeconds` as null.
8. THE Reference_Statistics SHALL compute the heartbeat statistic with the steps above only, and SHALL use neither the Usual_Interval nor the Silence_Margin.

### Requirement 9: Grid statistics

**User Story:** As a validator, I want the generation, demand and frequency statistics computed as the method describes, so that the Iberian grid figures are reproduced and missing values are never read as zero.

#### Acceptance Criteria

1. WHEN a level series and an onset are given, THE Reference_Statistics SHALL form `pre` from the non-null values in `[onset - 5 h, onset - 30 min)` and `post` from the non-null values in `[onset - 30 min, onset + 3 h)`.
2. THE Reference_Statistics SHALL return `medianBefore`, `minAfter`, and `minOverNormal = minAfter / medianBefore` rounded to three decimals.
3. IF `pre` or `post` is empty, or `medianBefore` is zero, THEN THE Reference_Statistics SHALL return `minOverNormal` as null.
4. THE Reference_Statistics SHALL return `missingAfter` as the number of null values in `[onset - 30 min, onset + 3 h)`.
5. THE Reference_Statistics SHALL compute the series `Load`, `Nuclear`, `Solar`, `Wind onshore` and `Fossil gas` of energy-charts by signal name, and the `real` signal of Red Eléctrica.
6. THE Reference_Statistics SHALL return for the frequency series `minHz`, `minAtUtc` as the first second at which `minHz` occurs, `secondsFromOnset = minAtUtc - onset`, and `medianHz` as the median of all non-null values.

### Requirement 10: The validate command and the acceptance gate

**User Story:** As a maintainer, I want one command that proves the engine against the reference, so that a mismatch cannot pass unseen.

#### Acceptance Criteria

1. WHEN `npm run validate` runs, THE Validator SHALL compute the Reference_Statistics for all 13 Events from `fixtures/` through the adapters, using the Assumed_Onset, and SHALL compare them with `reference/expected.json`.
2. WHEN `npm run validate` runs, THE Validator SHALL compute the heartbeat and grid statistics for the Iberian Event and SHALL compare them with `reference/iberia-witnesses.json`.
3. THE Validator SHALL require counts, window starts, timestamps, lists, and values in seconds, hertz and megawatts to equal the reference value after rounding to the precision written in the reference file.
4. THE Validator SHALL require every ratio and share to be within 0.02 of the reference value.
5. THE Validator SHALL not compare the figures of `iberia2025OtherWitnesses` with computed figures, and SHALL state in the Scoreboard that they are hand measurements with different bins.
6. IF any compared value differs beyond its tolerance, THEN THE Validator SHALL list each mismatch with its path, expected value and computed value, and SHALL exit with a non-zero code.
7. IF a fixture file that a comparison needs is absent, THEN THE Validator SHALL report that comparison as "not run" and SHALL not count it as passed.
8. WHEN every comparison that could run has passed and at least one comparison is "not run", THE Validator SHALL report the overall result as "partial" and SHALL name the missing fixtures.
9. THE Validator SHALL write `validation/scoreboard.json` and `validation/SCOREBOARD.md`, each starting with a header that names the script and the input files that produced it.
10. THE Validator SHALL write no file inside `reference/` and no file inside `fixtures/`.
11. THE Validator SHALL write into the Scoreboard only figures computed by the Engine, and SHALL write no payload or series copied from IODA or RIPEstat.
12. IF the Validator itself cannot read an adapter result (an Adapter_Error), THEN THE Validator SHALL report the comparison as an error that names the file, and SHALL keep it apart from "not run" and from a mismatch.
13. WHEN `npm run validate` runs, THE Validator SHALL also compare the earlier-week statistics of Requirement 38 with `reference/earlier-weeks.json` under criteria 3 and 4, and SHALL include that comparison in the acceptance gate.

### Requirement 11: Baseline and fleet drift

**User Story:** As a statistician, I want each Family measured against its own normal in its own zone, with the kind of baseline stated, so that chronic disconnections in one country do not look like outages and no history is invented.

#### Acceptance Criteria

1. WHERE at least two earlier weeks of a Detecting_Family exist for a Zone and an hour of week, THE Engine SHALL compute an Hour_Of_Week_Baseline from the values of that hour in the earlier weeks that exist, up to 8.
2. THE Engine SHALL use no global constant as a Baseline.
3. WHERE fewer than 8 weeks of history exist for an hour, THE Engine SHALL widen the Baseline_Spread by the rule written in the Detector_Settings.
4. WHERE fewer than two earlier weeks exist for a Family and a Zone, THE Engine SHALL use the Same_Day_Baseline.
5. THE Engine SHALL invent no history, and SHALL not copy, extend or interpolate earlier weeks that do not exist.
6. THE Engine SHALL report with every Baseline its Baseline_Kind and the number of earlier weeks behind it, with the number set to 0 for a Same_Day_Baseline.
7. IF the window of a Same_Day_Baseline holds fewer than 4 bins, THEN THE Engine SHALL give that Family no Evidence and SHALL list it as "baseline too short".
8. IF no history and no Same_Day_Baseline window exists for a Family in a Zone, THEN THE Engine SHALL give that Family no Evidence and SHALL list it as "no baseline" in the zone result.
9. THE Engine SHALL track Fleet_Drift per Family with an exponentially weighted moving average of the Family's size between weeks, with the half-life from the Detector_Settings (initial value 4 weeks, an assumption).
10. WHILE an Episode is open in a Zone, THE Engine SHALL leave the Fleet_Drift and the Baseline of that Zone unchanged.
11. THE Engine SHALL compute every Baseline from data earlier than the Bin being scored.
12. WHEN the Baseline of a Device_Family is built from history, THE Engine SHALL compare the same hour of week only, so that the amateur-radio dip at the top of each hour is compared with the same dip.
13. THE Validator SHALL report every detection figure of the Scoreboard split by Baseline_Kind.
14. THE Engine SHALL take the Baseline_Slot of a Family from the `baselineSlot` that the Witness_Descriptor carries, and SHALL use one hour where none is declared.
15. WHEN a Family declares a Baseline_Slot, THE Engine SHALL compute its Hour_Of_Week_Baseline and its Fleet_Drift per slot of that length, and SHALL compare a Bin only with the slot of the same position in the earlier weeks.

### Requirement 12: Witness input, staleness and unreachable sources

**User Story:** As an operator, I want a stale or unreachable source to add no evidence, so that a broken feed is never read as a blackout.

#### Acceptance Criteria

1. THE Engine SHALL accept Observations from any subset of the Witness_Descriptors it is given, and SHALL return a result for a Zone with one Witness, with several, or with none.
2. WHEN a Witness has no Observation newer than its maximum age at the Bin being scored, THE Engine SHALL mark that Witness "stale" and SHALL give it zero Evidence.
3. WHEN a caller reports a Witness as unreachable, THE Engine SHALL give it zero Evidence and SHALL list it as "unreachable", separate from "silent".
4. WHEN a level value is null, THE Engine SHALL treat it as missing, SHALL give it zero Evidence and SHALL not replace it with zero.
5. THE Engine SHALL list in every zone result which Witnesses were used, which were stale, which were unreachable and which had no baseline.
6. WHEN a zone result has no usable Witness, THE Engine SHALL return Level `none` with the text "No witnesses here" in the result as data.
7. WHEN the Engine is given no IODA data and no RIPEstat data, THE Engine SHALL return a zone result from the other Witnesses.
8. WHERE IODA or RIPEstat data is given, THE Engine SHALL add its Evidence to the zone result.
9. IF a Witness_Descriptor names a Family twice, THEN THE Engine SHALL return a typed error value.
10. IF a Witness_Descriptor lacks its Block id, its detects flag or its feeds-attribution flag, THEN THE Engine SHALL return a typed error value that names the Family.
11. IF an Observation names a Family that has no Witness_Descriptor, THEN THE Engine SHALL return a typed error value that names the Family.

### Requirement 13: Evidence from device Witnesses

**User Story:** As a statistician, I want the evidence of `k` silent of `n` written as a likelihood ratio against an outage that comes on top of the baseline, so that a small population gives weak evidence by construction and fewer silent devices than usual is evidence against an outage.

#### Acceptance Criteria

1. THE Engine SHALL compute the Evidence of a Device_Family and Bin as the natural logarithm of `P(k | outage)` divided by `Binomial(k; n, p0)`, where `p0` is the Baseline_Silence_Rate of that Family and Zone.
2. THE Engine SHALL compute `P(k | outage)` as `(1 - I(p0; k + 1, n - k + 1)) / ((n + 1)(1 - p0))`, where `I` is the regularised incomplete beta function, which is the probability of `k` silent when each device is silent with probability `p0 + d (1 - p0)` and the dark share `d` is uniform between 0 and 1.
3. WHEN a device Witness gives down events, THE Engine SHALL count `k` as the number of distinct devices with a down event in the Bin, so that a device with several down events counts once.
4. WHEN a heartbeat Witness is scored, THE Engine SHALL count `k` as the number of devices with a Known_Rhythm that are Silent_Devices, and SHALL set `n` to the number of devices with a Known_Rhythm.
5. THE Engine SHALL compute the Usual_Interval of a heartbeat device as the larger of the median of its Gap_Ring and the Cadence_Floor of its source.
6. THE Engine SHALL keep the Gap_Ring of each heartbeat device at a fixed size from the Detector_Settings.
7. IF a heartbeat device has fewer than 4 gaps in its Gap_Ring, THEN THE Engine SHALL leave that device out of both `n` and `k`.
8. WHEN the time since the last report of a heartbeat device exceeds the Silence_Margin times its Usual_Interval, THE Engine SHALL count that device as silent.
9. THE Engine SHALL measure `p0` for a Family of citizen sensors from the silent bins of the devices of that Family and Zone, so that sensors that often fall silent for their own reasons need more silence to give the same Evidence.
10. THE Engine SHALL give an Evidence of zero when `n` is zero.
11. THE Engine SHALL apply no cap to the Evidence of a Bin with a small `n`, so that the weakness of small populations comes from the formula of criterion 2 only.
12. THE Engine SHALL test the formula against the worked examples that follow, with the results computed by hand: 0 silent of 10 at `p0 = 0.3` gives `-ln 11 = -2.398`, and 4 silent of 10 at `p0 = 0.1` gives `2.200`.
13. THE Engine SHALL test the silence rule against a worked example with a Gap_Ring, a Cadence_Floor, a Silence_Margin and a time since the last report fixed by hand.
14. THE Engine SHALL give Evidence only for Detecting_Families.
15. THE Engine SHALL compute `p0` as `(silent + 0.5) / (devices + 1)`, with `silent` and `devices` pooled over all baseline bins of that Family and Zone, and SHALL apply no clamp and no epsilon to it.
16. WHEN `k` is 0, THE Engine SHALL return the Evidence `-ln(n + 1)` for every `p0` in the open interval 0 to 1.

### Requirement 14: Evidence from level Witnesses

**User Story:** As a statistician, I want the deviation from baseline in units of the baseline spread followed by a local-level filter, so that a drop below the normal of that hour counts as evidence, a rise counts against, and a missing bin counts for nothing.

#### Acceptance Criteria

1. THE Engine SHALL track each Level_Family that is a Detecting_Family with a local-level Kalman filter that runs on its Level_Deviation, so that one pair of noise settings serves every unit of measurement.
2. THE Engine SHALL compute the standardised innovation `z` of each Bin as the innovation divided by the square root of its predicted variance.
3. THE Engine SHALL compute the Evidence of a Level_Family and Bin as `z² / 2 + ln(√(2π) / D) + ln(Φ(z + D) - Φ(z))`, where `D` is the Drop_Scale (`levelDropScale`) of the Detector_Settings and `Φ` is the standard normal distribution function. THE Drop_Scale SHALL shape the likelihood of the outage hypothesis and SHALL not cap the Evidence.
4. WHEN a level value is missing, THE Engine SHALL skip the update for that Bin, SHALL add no Evidence, and SHALL not shrink the predicted variance.
5. THE Engine SHALL give a series with a missing value the same Evidence as the series with that Bin removed and the time axis kept.
6. THE Engine SHALL test the filter against a worked example whose innovation, gain and updated state are computed by hand.
7. WHEN a Level_Family has one measurement and zero noise, THE Engine SHALL return that measurement as the filtered value.
8. THE Engine SHALL give no Evidence to detection for a Family that is not a Detecting_Family, and SHALL still evaluate its level series for the attribution test when it is an Attribution_Family, with the two-sided Evidence of Requirement 42 for a frequency series.
9. IF the Baseline_Spread of a Level_Family is zero for a Bin, THEN THE Engine SHALL give that Family no Evidence for that Bin and SHALL list it as "no spread".
10. WHILE no Episode is open in the Zone and the standardised innovation of a Bin lies beyond the Innovation_Gate of the Detector_Settings (initial value 4), THE Engine SHALL predict the filter forward without correcting it.
11. THE Engine SHALL test the gate with a drop that lasts ten Bins and an Episode open from the first Bin of the drop, and the test SHALL show that the filtered level and the variance stay at their pre-drop values and that the standardised innovation stays beyond the gate for all ten Bins.
12. THE Engine SHALL test the Evidence against the hand-computed values for `D = 10`: `-2.077` for `z = 0`, `6.616` for `z = -4` and `-3.744` for `z = +4`, each to three decimals.
13. FOR ALL valid standardised innovations, a rise in the value SHALL not raise the Evidence, with the filter state held equal, and the Evidence of a rise SHALL be negative.
14. WHILE an Episode is open in a Zone, THE Engine SHALL hold the level filter of each Level_Family of that Zone as a Frozen_Filter: it SHALL neither correct nor predict, and its predicted variance SHALL not grow from one Bin to the next, so that an outage is never learnt as normal.
15. WHILE an Episode is open in a Zone, THE Engine SHALL compute the standardised innovation of each Bin against the state of the Frozen_Filter, so that the Evidence of the Bin stays defined.
16. WHILE no Episode is open in a Zone and the standardised innovation of a Level_Family is beyond the Innovation_Gate, THE Engine SHALL only predict the filter, so that its variance grows, and THE Engine SHALL correct the filter again at the first Bin `m` (counted from the start of the shift) with `m ≥ 2 (Δ / g)² - 1`, where `Δ` is the shift in Baseline_Spread units and `g` is the Innovation_Gate, so that a level change that is not an outage is learnt (for `Δ = 12` and `g = 4` that is Bin 17), with no Bin counter and no setting for that purpose.
17. THE design document SHALL give by hand two traces: the ten-Bin drop with an Episode open (Frozen_Filter, criterion 11) and a step in the level that persists with no Episode open, which is predicted while beyond the gate and learnt again at the Bin given by criterion 16.
18. THE Engine SHALL keep the filter state of a level series that serves several Zones (a frequency series) separately for each Zone, so that an Episode in one Zone freezes the filter of that Zone only.
19. WHEN an Episode closes in a Zone, THE Engine SHALL unfreeze the filters of that Zone at the Bin of the close and SHALL keep their state as it was frozen.

### Requirement 15: Dark share per Family

**User Story:** As a statistician, I want an honest share with its uncertainty for each Family, so that three devices never give "0 for certain" and a step from nobody to everybody silent is followed quickly.

#### Acceptance Criteria

1. THE Engine SHALL compute the Family_Dark_Share of each Device_Family that is a Detecting_Family as a windowed Jeffreys posterior: the Beta-Binomial update of the Jeffreys prior `Beta(0.5, 0.5)` with the counts of the last `M` Bins, with `M` from the Detector_Settings (initial value 5, an assumption).
2. THE Engine SHALL keep the sum of the two Beta parameters of a Family_Dark_Share at no more than `n + 1`, so that consecutive Bins that look at the same devices never claim more than one look at the fleet.
3. THE Engine SHALL return the Family_Dark_Share as a mean and a variance, with the mean in the open interval 0 to 1 and the variance below 0.25.
4. WHEN 0 of 3 devices are silent, THE Engine SHALL return the posterior `Beta(0.5, 3.5)`, a mean of 0.125 and a standard deviation of 0.148 to three decimals, and THE Engine SHALL return the same figures after 100 successive Bins of 0 silent of 3.
5. THE Engine SHALL return a mean that is neither exactly 0 nor exactly 1 for any `n` with finite counts.
6. WHEN a Level_Family has no device counts, THE Engine SHALL give it no Family_Dark_Share and SHALL not invent one from the level ratio.
7. THE Engine SHALL return with each Family_Dark_Share its Dark_Share_Interval, from the 5th to the 95th percentile of the Beta_Match of its mean and variance.
8. THE Engine SHALL return a Dark_Share_Interval that lies within 0 to 1 and contains the estimate, and SHALL widen the interval until it contains the estimate where the percentiles alone would exclude it, setting the field `intervalWidened` to true in that case and to false otherwise.
9. IF the mean and variance of a Family_Dark_Share fit no Beta_Match, THEN THE Engine SHALL return the interval 0 to 1 and SHALL state in the result that the interval is the full range because no Beta distribution fits.
10. THE Engine SHALL test the interval of 0 silent of 3 against bounds written in the test as literals from an independent computation of `Beta(0.5, 3.5)`.
11. THE Engine SHALL test the widening against the hand-computed case `Beta(0.01, 1)`: its mean is `0.01 / 1.01 = 0.0099` and its 95th percentile is `0.95^100 = 0.0059`, so THE Engine SHALL move the upper end up to the mean and SHALL set `intervalWidened` to true.
12. THE Engine SHALL return `intervalWidened` as a field of the interval output, and SHALL not return it as a Fact.
13. WHEN the observation of a Device_Family steps from 0 silent of `n` to `n` silent of `n` and stays there, THE Engine SHALL return a Family_Dark_Share mean above one half within three Bins of the step, for `n` of 3 and for `n` of 100.
14. WHEN an Episode opens or closes, THE Engine SHALL cut the memory of earlier Bins in each Family_Dark_Share, so that the estimate restarts from the Jeffreys prior and the current Bin.

### Requirement 16: Late data

**User Story:** As an operator, I want an observation that arrives late to correct its own bin, so that the final state does not depend on delivery order.

#### Acceptance Criteria

1. THE Engine SHALL keep, per Zone, the last `L` Bins of every Family of that Zone and one copy of the state of the Zone at the start of that window, with `L` from the Detector_Settings (initial value 12 Bins, an assumption).
2. WHEN an Observation arrives for a Bin inside the Late_Window, THE Engine SHALL correct that Bin and SHALL replay all recursions from the copy of the state.
3. WHEN an Observation arrives for a Bin older than the Late_Window, THE Engine SHALL leave the state unchanged and SHALL return the typed result "too late" for that Observation.
4. THE Engine SHALL give an observation delivered late inside the Late_Window the same final state as the same Observation delivered on time.
5. THE Engine SHALL mark the output of every Bin inside the Late_Window as Provisional.
6. WHEN a Bin leaves the Late_Window, THE Engine SHALL move the copy of the state forward and SHALL mark that Bin as final.
7. WHEN the same Observation is delivered twice for one Bin and Witness, THE Engine SHALL give the same state as when it is delivered once.

### Requirement 17: Onset

**User Story:** As a statistician, I want onset found by a cumulative sum whose threshold comes from the false-alarm target, so that the threshold is not tuned by eye and a constant Evidence adds up exactly.

#### Acceptance Criteria

1. THE Engine SHALL run one CUSUM per Detecting_Family on the time of the data, never on the time of arrival, with the update `cusum = min(cap, max(0, previous + evidence))` and no drift term.
2. THE Engine SHALL compute the Block_Statistic of each Block as the weighted mean of the CUSUM values of its Detecting_Families, with the weights of Requirement 18.4 and 18.5, and SHALL compute the Onset_Statistic as the sum of the Block_Statistic values.
3. THE Engine SHALL compute the Onset_Threshold as `ln(bins per day × zones ÷ false alarms allowed per day)`, with the false alarms allowed per day derived from the False_Alarm_Target, and SHALL raise it by the calibration factor of the Detector_Settings.
4. THE Validator SHALL derive the calibration factor from the Calibration_Windows only, SHALL never use a Measurement_Window for it, and SHALL write the factor and the Calibration_Windows used into the Detector_Settings before measuring detection.
5. THE Engine SHALL set the onset of an Episode to the earliest Bin at which a contributing Family's CUSUM last stood at zero before the Onset_Statistic crossed the threshold.
6. THE Engine SHALL give a Family with zero or missing Evidence a CUSUM that does not rise.
7. THE Engine SHALL test the CUSUM against a worked example whose statistic at each Bin is computed by hand.
8. WHEN two Families have different delivery delays but the same data times, THE Engine SHALL give the same onset as when their delays are equal.
9. THE Engine SHALL cap the CUSUM of each Detecting_Family at twice the Onset_Threshold, so that the CUSUM can come back down when the Evidence turns negative.
10. WHEN every Bin of a Detecting_Family carries the same Evidence `e` above zero and the CUSUM starts at zero, THE Engine SHALL grow that CUSUM by exactly `e` per Bin until it reaches the cap.

### Requirement 18: P(outage)

**User Story:** As a person away from the zone, I want the probability that an outage is under way, so that I know how likely it is. How sure the engine is shows in the probability, the level and the provisional flag.

#### Acceptance Criteria

1. THE Engine SHALL run a two-state hidden Markov model (`normal`, `outage`) forward over the zone Evidence of the Detecting_Families, so that the likelihood ratio of the two states is exactly `exp(E)` for the zone Evidence `E`, and SHALL use no typed emission weight.
2. THE Engine SHALL return P_Outage as the forward probability of the state `outage`, as a point value with no lower and no upper bound.
3. THE Engine SHALL add Evidence across independent Blocks.
4. THE Engine SHALL combine the Evidence of Families inside one Block as a weighted mean, with weights proportional to the devices expected and adding up to one.
5. WHILE at least one Family of a Block has devices expected, THE Engine SHALL give the whole weight to the Families of that Block that have devices expected, shared in proportion to their devices expected, and SHALL give zero weight to the Families of that Block that have none, and WHILE no Family of a Block has devices expected, THE Engine SHALL give each Family of that Block the weight `1 / (number of Families of the Block)`.
6. THE Engine SHALL return P_Outage within 0 to 1 inclusive.
7. THE Engine SHALL test the forward step against a worked example with the transition probabilities, the Evidence and the resulting probabilities computed by hand.
8. THE Engine SHALL give the same result for the same Evidence regardless of the order of the Families and of the Witnesses.
9. THE Engine SHALL return with P_Outage the Provisional flag of its Bin and the Level of the zone.
10. THE Engine SHALL derive the two transition probabilities from the settings `outages per zone and year` and `expected hours of an outage` as `outages per year ÷ bins per year` into outage and `1 ÷ (expected hours × 12)` out of it, and for the initial values 1 and 6 SHALL obtain `1 / 105,192` and `1 / 72`, with a resting probability of outage of `72 / 105,264`.
11. WHEN a Zone has an open Episode whose Fused_Dark_Share has fallen below half of its peak since the Episode opened, THE Engine SHALL return the Recovering_Label for that Zone, and SHALL not treat it as a state of the hidden Markov model.
12. WHEN a Family has several Evidence_Signals with a value in a Bin, THE Engine SHALL give the Evidence of that Family the mean of the Evidence of those signals with equal weights, and SHALL give no weight to a signal that is not an Evidence_Signal.

### Requirement 19: Attribution

**User Story:** As a person affected, I want to know whether the cause looks electrical or like an internet failure, so that I know what to expect.

#### Acceptance Criteria

1. THE Engine SHALL run a sequential probability ratio test between "power" and "internet only" for each Zone.
2. THE Engine SHALL feed the test only from Attribution_Families: the Evidence_Signals of the grid Family (demand), grid frequency, routing, and any battery-report family that a registry declares with feeds attribution = yes, and SHALL show the generation series without weighing them.
3. THE Engine SHALL return one of `electrical`, `internet_disruption` or `undetermined`.
4. WHILE the test statistic lies between the lower and the upper threshold of the Detector_Settings, THE Engine SHALL return `undetermined`.
5. THE Engine SHALL give zero weight in the test to every Family declared with feeds attribution = no, including every Internet_Dependent_Family.
6. WHEN routing data is given for a Zone and an Episode, THE Engine SHALL form one Routes_Observation for that Zone and Episode as the latest available ratio, and SHALL add its Attribution_Weight to the test once, re-using that Routes_Observation and never adding it again in a later Bin of the same Episode.
7. WHEN no Attribution_Family has an Observation that can tell the two causes apart, THE Engine SHALL return `undetermined`.
8. THE Engine SHALL return with the Attribution the two figures behind it: the test statistic and the lower and upper threshold.
9. THE Engine SHALL test the test statistic against a worked example computed by hand.
10. WHEN a browser battery report changes from charging to battery, THE Engine SHALL count it as evidence for `electrical`, and WHEN a browser reports only "charging" or no report, THE Engine SHALL give zero weight.
11. THE Engine SHALL compute the Attribution_Weight of a yes-or-no observation with no baseline from counts in `reference/` or `fixtures/` read by code, with a Jeffreys prior, and SHALL hold no such weight typed in code or in the Detector_Settings.
12. WHERE no reference case exists for one side of a ratio, THE Engine SHALL use the probability one half for that side.
13. WHILE the reference set holds no internet-only Event, THE Engine SHALL set `attributionCalibration` to `uncalibrated` in every Attribution output, and SHALL return that field as a field of the output and not as a Fact.
14. THE Engine SHALL count an observation that is not independent from Bin to Bin once per Episode in the test.
15. THE Engine SHALL list in the witness list of the zone result what the routes did (`intact`, `not_intact` or no data).
16. THE Engine SHALL return no answer other than `electrical`, `internet_disruption` and `undetermined`.
17. IF the Attribution_Weights of the Observations of an Episode, with routes alone, do not cross a threshold of the test, THEN THE Engine SHALL return `undetermined` for that Episode, and the Engine SHALL not set a threshold to force a result.
18. THE design document SHALL show with numbers, from the counts of `reference/` and `fixtures/`, whether a Routes_Observation alone can cross a threshold of the test.
19. WHEN an Evidence_Signal of the grid Family or a grid-frequency series has a level Observation in a Bin, THE Engine SHALL add to the test the Evidence of that signal for that Bin, as the Attribution_Weight (drop against normal for demand, Requirement 42 for frequency), in every Bin where the Observation is present.
20. WHEN a grid or grid-frequency value is missing or has no baseline spread in a Bin, THE Engine SHALL add zero to the test for that Family and Bin.
21. WHEN an Episode opens, THE Engine SHALL start the test statistic at zero.
22. WHEN the test statistic first reaches a threshold of the Detector_Settings, THE Engine SHALL set the statistic to that threshold and fix the Attribution of the Episode at that answer until the Episode closes, so that the statistic is absorbed at its threshold and the answer does not change within the Episode, except through the replay of Requirement 16, which can change both.
23. THE design document SHALL show, with the Iberian fixture, the Bin at which the test statistic first crosses its upper threshold and the Families that caused it.

### Requirement 20: Fused dark share

**User Story:** As a reader, I want one dark-share estimate for the zone with an interval that never claims more certainty than the evidence allows.

#### Acceptance Criteria

1. THE Engine SHALL compute the Fused_Dark_Share in information form from the Family_Dark_Share figures of one Bin, with no memory from earlier Bins.
2. THE Engine SHALL feed the combination with the Family_Dark_Share mean and variance of each Device_Family that is a Detecting_Family, and SHALL never use the raw `k / n`.
3. THE Engine SHALL add information across independent Blocks.
4. THE Engine SHALL average the Family_Dark_Share figures inside a Block with weights proportional to the inverse of their variance and adding up to one, and SHALL take the variance of the Block as `(Σ wᵢ σᵢ)²`, so that the variance of the Block is never below the smallest variance of its Families.
5. THE Engine SHALL give the same Fused_Dark_Share for the same Family_Dark_Share figures of one Bin whatever the Fused_Dark_Share of earlier Bins was.
6. THE Engine SHALL return the Fused_Dark_Share within 0 to 1, with its Dark_Share_Interval computed as in Requirement 15, lying within 0 to 1 and containing the estimate, and with the field `intervalWidened` set as in Requirement 15.
7. THE Engine SHALL test the combination against a worked example computed by hand.
8. WHEN a Zone has one Family, THE Engine SHALL return the mean and the variance of that Family as the Fused_Dark_Share.
9. WHEN a Zone has several Families, THE Engine SHALL return a Fused_Dark_Share between the smallest and the largest Family mean.
10. IF the mean and variance of the Fused_Dark_Share fit no Beta_Match, THEN THE Engine SHALL return the interval 0 to 1 and SHALL state in the result that the interval is the full range because no Beta distribution fits.

### Requirement 21: Levels, kinds and alerts

**User Story:** As an operator, I want a level that tells me how well a disruption is supported and what kind it is, so that only well-supported disruptions raise an alert and the word "blackout" is used only when the cause is electrical.

#### Acceptance Criteria

1. WHEN the Onset_Statistic crosses the Onset_Threshold upward, THE Engine SHALL return Level `watch`.
2. WHEN the Onset_Statistic has crossed the Onset_Threshold and at least two independent Blocks each have a Block_Statistic above the Block_Threshold, THE Engine SHALL return Level `confirmed`.
3. THE Engine SHALL set the Alert flag to true only for Level `confirmed`, and SHALL set it to false otherwise.
4. THE Engine SHALL return with the Level the Families and Blocks that support it.
5. WHEN several Families of one Block report Evidence, THE Engine SHALL count that Block once.
6. THE Engine SHALL count no Family that is not a Detecting_Family toward the Level.
7. THE Engine SHALL return with every Level above `watch` the kind given by the Attribution, which is `electrical`, `internet_disruption` or `undetermined`.
8. THE Engine SHALL set the Kind_Label of a result from its kind, and SHALL use the words "power outage" and "blackout" in a label only WHEN the kind is `electrical`.
9. WHEN the kind is `internet_disruption` or `undetermined`, THE Engine SHALL label the result as a disruption, with "internet" or "cause undetermined".
10. WHEN a Block holds RIPE Atlas probes and another Block holds IODA families, THE Engine SHALL allow the two Blocks together to reach Level `confirmed`.
11. IF a Family has no declared Block, THEN THE Engine SHALL return the typed error value of Requirement 12 and SHALL not treat that Family as a Block of its own.
12. THE Validator SHALL list the Block map and the detects and feeds-attribution flags that it used in the Scoreboard.
13. THE Engine SHALL compute the Block_Threshold as `ln(1 ÷ Block_Error_Rate)`, so that the initial Block_Error_Rate of 0.05 gives `3.0` to one decimal.
14. THE Engine SHALL use no separate Detection_Threshold in any Level.

### Requirement 22: Magnitude

**User Story:** As a researcher, I want a size of the outage in person-hours with an interval and an honest label, so that nobody reads it as a customer count.

#### Acceptance Criteria

1. WHEN a Zone population and an Episode duration are given, THE Engine SHALL return Magnitude as `log10(population × Fused_Dark_Share × duration in hours)`.
2. THE Engine SHALL return the interval of the Magnitude by applying the same formula to the lower and to the upper bound of the Dark_Share_Interval of the Fused_Dark_Share, so that the interval has the 90 % level of the Dark_Share_Interval. The interval is a value of `log10` and does not lie in 0 to 1.
3. IF the lower bound of the Dark_Share_Interval is zero, THEN THE Engine SHALL return no lower bound of the Magnitude and SHALL state that the lower bound is unbounded.
4. IF the Fused_Dark_Share is zero, THEN THE Engine SHALL return no Magnitude.
5. THE Engine SHALL label Magnitude "uncalibrated" unless a caller passes an official figure for that Zone and Episode.
6. WHERE an official figure is passed, THE Engine SHALL label Magnitude "calibrated" and SHALL carry the official source id.
7. THE Engine SHALL return no customer count under any input.
8. WHEN no Zone population is given, THE Engine SHALL return no Magnitude and SHALL state that the population is missing.
9. THE Engine SHALL return the Dark_Share beside Magnitude with the unit "share of witnesses dark".

### Requirement 23: Hindsight curve

**User Story:** As a researcher, I want a curve for a closed episode that includes every late observation, so that I can see the best estimate after the fact without it replacing what was published live.

#### Acceptance Criteria

1. WHERE a closed Episode and its stored Bins are given, THE Engine SHALL compute the Hindsight_Curve by running the same computation as the real-time series again, once every late observation of that Episode is in.
2. THE Engine SHALL label every Hindsight_Curve figure "hindsight".
3. THE Engine SHALL leave the real-time series unchanged when it computes the Hindsight_Curve.
4. THE Engine SHALL use no smoothing pass and no recursion that is not one of the nine pieces to compute the Hindsight_Curve.
5. WHEN no observation of the Episode arrived late, THE Engine SHALL return a Hindsight_Curve equal to the real-time series, apart from the label.

### Requirement 24: Determinism and state

**User Story:** As an operator running the engine in a Worker that forgets everything between runs, I want the state to be plain data that returns exactly after being stored and loaded.

#### Acceptance Criteria

1. WHEN the same input is given twice, THE Engine SHALL return outputs that are equal bit for bit.
2. THE Engine SHALL keep its state as a value that contains only finite numbers, strings, booleans, nulls, arrays and plain objects.
3. FOR ALL valid states, serialising the state to JSON then parsing it SHALL produce a state equal to the original (round-trip property).
4. THE Engine SHALL use constant memory per Family and Zone for the recursions, apart from the Late_Window, and constant memory per heartbeat device for its Gap_Ring.
5. THE Engine SHALL do constant work per Bin and Family for each of the nine pieces, apart from the replay of the Late_Window.

### Requirement 25: Detector settings fixed before measuring

**User Story:** As a statistician, I want every threshold fixed before I measure, so that nobody tunes the detector to the answer.

#### Acceptance Criteria

1. THE Engine SHALL read every fixed number of the Detector from the Detector_Settings and SHALL hold no such number in the code of a piece.
2. THE Detector_Settings SHALL hold the False_Alarm_Target of at most 1 false alarm per 10,000 Control_Zone hours.
3. THE Detector_Settings SHALL hold the Block_Error_Rate, with the initial value 0.05, from which the Block_Threshold of Requirement 21 follows, and SHALL hold it separately from the Onset_Threshold of Requirement 17.
4. THE Detector_Settings SHALL hold the Silence_Margin with the initial value 3, the minimum number of gaps with the initial value 4, the Gap_Ring size, and the Cadence_Floor of each heartbeat source.
5. THE Detector_Settings SHALL hold the level of the Dark_Share_Interval as the 5th and the 95th percentile.
6. THE Detector_Settings SHALL hold the disagreement threshold used by Requirement 32, with the initial value 0.25 and the Setting_Kind `assumption`, and SHALL state in its sentence that the value is not measured.
7. THE Validator SHALL apply the same Detector_Settings to every Event and every Control_Zone.
8. THE Validator SHALL apply no setting that depends on the identity of an Event or a Zone.
9. IF an Event is not detected under the Detector_Settings, THEN THE Validator SHALL report it as missed.
10. WHEN a number in the Detector_Settings changes, THE Validator SHALL regenerate the Scoreboard, and the Scoreboard SHALL record a hash of the settings it used.
11. THE Detector_Settings SHALL be a committed file with a version number.
12. THE Detector_Settings SHALL hold every threshold before any measurement of detection, and WHEN a threshold changes, THE Validator test SHALL fail until `validation/scoreboard.json` records the hash of the committed settings.
13. THE Detector_Settings SHALL hold the threshold that decides a Routes_Observation, fixed before measuring.
14. THE Detector_Settings SHALL hold the Drop_Scale `D` as `levelDropScale` (initial value 10), the Innovation_Gate (initial value 4), the noise settings of the level filter in Baseline_Spread units, the outages per zone and year with the initial value 1, and the expected hours of an outage with the initial value 6.
15. THE Detector_Settings SHALL hold no detection threshold, no drift term of the CUSUM, no forgetting factor of the dark share, no weight of the hidden Markov model, no covariance intersection weight and no process noise bump of the fusion.
16. THE Detector_Settings SHALL hold the window `M` of the Family_Dark_Share (initial value 5) and its parameter `q` (initial value 0.5), the Late_Window `L` (initial value 12 Bins), the Fleet_Drift half-life (initial value 4 weeks), `episodeQuietBins` (initial value 3) and the variance rule of the fusion inside a Block, `(Σ wᵢ σᵢ)²`, each with the Setting_Kind `assumption`.
17. THE Detector_Settings SHALL hold no setting named `levelMaxDrop` or `gateRelearnBins`, and THE settings test SHALL fail WHEN either name appears.

### Requirement 26: Detector scoreboard

**User Story:** As a judge, I want a scoreboard of what the detector found, how fast, of what kind and how often it was wrong, so that the claims can be checked.

#### Acceptance Criteria

1. WHEN `npm run validate` runs, THE Validator SHALL run the Detector over every Event window and over the Control_Zones with the Detector_Settings.
2. THE Validator SHALL report events detected out of events, counting an Event as detected when a Level of at least `watch` is reached in an Affected_Zone inside the Event_Window, and separately when `confirmed` is reached.
3. THE Validator SHALL report for each detected Event the delay in seconds from the Verified_Onset to the first `watch` and to the first `confirmed`, with a negative delay kept as a negative number.
4. WHERE an Event has no verified minute (Czechia), THE Validator SHALL use the Assumed_Onset for the delay and SHALL state this in the Scoreboard.
5. THE Validator SHALL report for each Event the kind that the Attribution gave at the first `confirmed` Bin, and the first Bin of the Event_Window, in ISO 8601 UTC to the minute, at which the Attribution gave a kind other than `undetermined` together with that kind, or "undetermined throughout".
6. THE Validator SHALL report false alarms per 1,000 Control_Zone hours, counting a false alarm as an alert (`confirmed`) and separately as a `watch` in a Control_Zone.
7. THE Validator SHALL state in the Scoreboard the number of Control_Zone hours behind each false-alarm figure, and SHALL print beside every false-alarm count its Control_Zone hours and the exact one-sided 95 % Poisson upper limit of the rate. A bare rate is never shown.
8. WHEN no false alarm is seen in `N` Control_Zone hours, THE Validator SHALL print the exact one-sided 95 % Poisson upper limit of the rate, `2.996 / N` for no alarm (the rounded `3 / N`), expressed per 1,000 Control_Zone hours, and SHALL not print zero. WHEN `k` alarms are seen it SHALL print the exact upper limit for `k` (`4.744 / N` for 1 and `6.296 / N` for 2), which it computes as the mean at which `k` or fewer events has probability 0.05.
9. WHEN `N` is below 10,000 Control_Zone hours, THE Validator SHALL state next to the figure that the target is bounded but not verified.
10. THE Validator SHALL use as controls the Control_Zones of each Event window (Measurement_Windows) and the Earlier_Week_Control_Zones of Requirement 31, and SHALL assign each window to calibration or to measurement as Requirement 47 says.
11. THE Validator SHALL report the same figures a second time with IODA and RIPEstat removed.
12. THE Validator SHALL report an ablation table with the same figures for each of the nine pieces removed in turn, and SHALL mark a piece whose removal changes no figure as "no change".
13. THE Validator SHALL define in the Scoreboard the neutral version of each piece used in the Ablation.
14. IF the data for a comparison is absent, THEN THE Validator SHALL report that line as "not run".
15. THE Validator SHALL write the Scoreboard figures as Facts with `certainty` `measured` for counts and `inferred` for detector outputs, with `sourceId` set to the Witnesses used.
16. THE Validator SHALL write in the Scoreboard the credit line of every source that contributed.
17. THE Validator SHALL write the Block map and the Detector_Settings hash in the Scoreboard.
18. THE Validator SHALL split every detection figure of the Scoreboard by Baseline_Kind.
19. THE Validator SHALL write no interval for P_Outage in the Scoreboard.
20. THE Validator SHALL compare on the Iberian Event the heartbeat statistic of `reference/METHOD.md` with the silent count of the Detector (devices with a Known_Rhythm that are Silent_Devices), and SHALL report both side by side with the Silence_Margin used.
21. THE Validator SHALL use the words "power outage" and "blackout" in the Scoreboard text only for a result whose kind is `electrical`, and SHALL describe other results as a disruption, with "internet" or "cause undetermined".
22. THE Validator SHALL report, for each row of the settings table of Requirement 7.4, the Events detected out of Events, the false alarms per 1,000 Control_Zone hours and the Control_Zone hours behind them, with the exact 95 % upper limit of Requirement 26.8 (`2.996 / N` for none) where no false alarm is seen.
23. THE Validator SHALL report the detection delay of the settings table as "not defined", and SHALL state in the Scoreboard that the settings table has no onset time.
24. THE Validator SHALL list in the Scoreboard the Control_Zones and the earlier weeks used as controls, with the number of Control_Zone hours of each, and SHALL print the list of Calibration_Windows and the list of Measurement_Windows separately.
25. THE Validator SHALL write in the Scoreboard the field `attributionCalibration` of each Event result.
26. THE Validator SHALL write, beside the calibration factor, the Control_Zone hours it rests on, the number of upward crossings that fixed it and the Baseline_Kind of the calibration windows.
27. THE Validator SHALL write one sentence that says whether calibration and measurement used the same Baseline_Kind or different ones, naming each when they differ. THE Validator SHALL build the sentence from the Baseline_Kind counts of the two groups of windows and not from a fixed text.
28. THE Validator SHALL change no setting after the Measurement_Windows have been run. THE Validator SHALL write a plain statement that compares the measured `confirmed` false-alarm rate (estimate and exact upper limit) with the target of 1 per 10,000 Control_Zone hours (0.1 per 1,000) and says "meets" (the upper limit is at or below the target), "does not meet" (the estimate is above it) or "bounded but not verified" (the estimate is at or below it and the upper limit is above it), from those numbers alone.
29. THE Validator SHALL report in the calibration section as computed figures the level that fixed the factor, the highest level the zone statistic can reach in the calibration windows (Blocks with data times the cap of one Block), whether the two are equal (the factor rests on saturation), and the crossings of the calibrated threshold in the calibration windows against the budget of crossings.

### Requirement 27: Properties of the detector

**User Story:** As a maintainer, I want the stated guarantees of the detector checked on thousands of random inputs, so that a change that breaks one fails the build.

#### Acceptance Criteria

1. FOR ALL valid inputs, P_Outage SHALL lie within 0 to 1 inclusive, and the Fused_Dark_Share and every Family_Dark_Share SHALL lie within 0 to 1 with each Dark_Share_Interval inside 0 to 1 and containing its estimate (Property_Test).
2. FOR ALL valid `n` and `p0`, raising the number of silent devices `k` with everything else equal SHALL not lower the Evidence and SHALL not lower P_Outage (Property_Test).
3. FOR ALL valid inputs, a permutation of the Witnesses and a permutation of the events inside a Bin SHALL give an equal result (Property_Test).
4. FOR ALL valid inputs, replaying the same input SHALL give an output equal bit for bit (Property_Test).
5. FOR ALL valid inputs, adding a Witness that reports "normal" SHALL not raise the Level (Property_Test).
6. FOR ALL valid inputs, a stale or unreachable Witness SHALL contribute zero Evidence (Property_Test).
7. FOR ALL valid `n` and `p0` in the open interval 0 to 1, the Evidence of 0 silent devices SHALL equal `-ln(n + 1)` (Property_Test).
8. FOR ALL valid inputs, a Zone with one Family SHALL have a Fused_Dark_Share equal to that Family's estimate, and a Zone with several Families SHALL have one between the smallest and the largest Family mean (Property_Test).
9. FOR ALL valid inputs, adding a Family from an independent Block SHALL not raise the variance of the Fused_Dark_Share, and adding a Family inside a Block SHALL not lower the variance of that Block below the smallest variance of the Families of that Block (Property_Test).
10. FOR ALL valid inputs, the Family_Dark_Share of a Family with three devices SHALL be neither exactly 0 nor exactly 1 (Property_Test).
11. FOR ALL valid inputs, an Observation delivered late inside the Late_Window SHALL give the same final state as the same Observation delivered on time (Property_Test).
12. FOR ALL valid inputs, the silence of any Family declared with feeds attribution = no SHALL leave the Attribution statistic unchanged (Property_Test).
13. FOR ALL valid level series, a series with a missing value SHALL give the same Evidence as the series with that Bin removed (Property_Test).
14. THE Engine SHALL pair each recursion (the baseline median and MAD, the Fleet_Drift average, the evidence formulas, the level Kalman filter, the Beta-Binomial update, the Late_Window replay, the CUSUM, the hidden Markov forward step, the sequential test and the fusion) with a worked example computed by hand in its test file.
15. FOR ALL valid inputs, a change in the Observations of a Family declared with detects = no SHALL leave P_Outage, the Fused_Dark_Share and the Level unchanged (Property_Test).
16. FOR ALL valid inputs, a label that contains "power outage" or "blackout" SHALL belong to a result whose kind is `electrical` (Property_Test).
17. FOR ALL valid inputs, a heartbeat device with fewer than 4 gaps SHALL leave `n` and `k` unchanged (Property_Test).
18. FOR ALL valid inputs, the Magnitude interval SHALL contain the Magnitude estimate WHEN both bounds exist (Property_Test).
19. FOR ALL valid inputs, a Zone with one Detecting_Family SHALL have an Onset_Statistic equal to the CUSUM of that Family at every Bin (Property_Test).
20. FOR ALL valid positive evidence values `e`, WHEN every Bin carries the evidence `e` and the CUSUM starts at zero, the CUSUM of each Detecting_Family SHALL grow by exactly `e` per Bin until it reaches its cap (Property_Test).
21. FOR ALL valid priors and counts `k` of `n`, WHEN the same `k` of `n` repeats for successive Bins, the Family_Dark_Share mean SHALL move from the prior mean towards `k / n` without ever passing it, and MAY stay where it is (Property_Test).
22. FOR ALL valid pairs of transition probabilities, WHEN the Evidence is zero for every Block and Bin, the two-state distribution SHALL settle at the stationary distribution `p_in / (p_in + p_out)` for the outage state within a tolerance fixed in the test (Property_Test).
23. FOR ALL valid inputs, WHEN a Zone has one Block, the input of the hidden Markov model SHALL equal the Evidence of that Block unchanged (Property_Test).
24. FOR ALL valid level series, WHEN the Kalman filter has one measurement and zero noise, it SHALL return that measurement, and the fusion with one Family SHALL return the estimate of that Family (Property_Test).
25. FOR ALL valid level states, raising the value SHALL not raise the Evidence (Property_Test).
26. FOR ALL valid inputs, the odds of the outage state after one forward step SHALL equal the predicted odds multiplied by `exp(E)` (Property_Test).
27. FOR ALL valid sequences of observations, the two Beta parameters of a Family_Dark_Share SHALL add up to at most `n + 1`, and 100 Bins of the same `k` of `n` SHALL leave the Jeffreys prior contribution unforgotten (Property_Test).
28. FOR ALL valid Blocks, the weights of Requirement 18.4 and 18.5 and the weights of Requirement 20.4 SHALL each add up to one (Property_Test).
29. FOR ALL valid sequences of weights, once the Attribution statistic of an Episode has reached a threshold, the Attribution of that Episode SHALL not change until the Episode closes (Property_Test).
30. FOR ALL valid level series and Bins inside an open Episode, the filter state and the predicted variance of a Frozen_Filter SHALL equal their values at the Bin before the Episode opened (Property_Test).
31. FOR ALL valid standardised innovations `z`, the frequency Evidence of `z` SHALL equal the frequency Evidence of `-z` (Property_Test).
32. FOR ALL valid inputs, the value of a signal that is not an Evidence_Signal SHALL leave the Evidence, P_Outage, the Level and the Attribution unchanged (Property_Test).
33. FOR ALL valid `D` above zero, the Evidence of a level Observation at `z = -m` SHALL be finite, SHALL not fall as `m` rises, and SHALL be higher at `m = 2D` than at `m = D`, so that `D` does not cap the Evidence (Property_Test).

### Requirement 28: Known artefacts

**User Story:** As a statistician, I want the known traps of the data each covered by a test, so that they cannot return unnoticed.

#### Acceptance Criteria

1. WHEN a Zone has chronic mass probe disconnections in its history, THE Engine SHALL give less Evidence for the same count than a Zone without them, and the Engine SHALL test this with a fixed example.
2. WHEN an amateur-radio dip falls at the top of an hour in both the Baseline and the Observation, THE Engine SHALL give zero Evidence, using the five-minute Baseline_Slot of the radio Family, and the Engine SHALL test this with a fixed example.
3. WHEN most reachable hosts have backup power, THE Engine SHALL report the Dark_Share and no customer count, and the Engine SHALL test that the Dark_Share of the Iberian probe data is the share of witnesses and not a customer figure.
4. WHEN a device has several down events in one Bin, THE Engine SHALL count it once, and the Engine SHALL test this with a fixed example.
5. WHEN routes stay intact while devices go silent, THE Engine SHALL keep the zone Level from the Detecting_Families and SHALL use the routes for Attribution only, and the Engine SHALL test this with a fixed example.
6. WHEN a browser cannot read its battery and reports "charging", THE Engine SHALL give zero weight to that report, and the Engine SHALL test this with a fixed example.

### Requirement 29: Method document

**User Story:** As a technical reader, I want a document that explains the model with its formulas, assumptions and limits, so that I can judge the claims.

#### Acceptance Criteria

1. THE Engine package SHALL ship `docs/METHOD.md` in English.
2. THE `docs/METHOD.md` SHALL give, for each of the nine pieces, its formula, its inputs, its output and its assumptions.
3. THE `docs/METHOD.md` SHALL list what the Engine cannot tell, including that it cannot predict the date of a blackout, cannot give a customer count without official calibration, and cannot detect an outage in a Zone with no Witness.
4. THE `docs/METHOD.md` SHALL list each setting of the Detector_Settings with its meaning, its Setting_Kind and the reason for its initial value.
5. THE `docs/METHOD.md` SHALL state which figures are generated by `npm run validate` and SHALL type no statistical figure by hand.
6. THE `docs/METHOD.md` SHALL record the decisions of the Decisions section of this spec and the reason for each, including which earlier decisions the later ones supersede.
7. THE `docs/METHOD.md` SHALL give the family table (Block, detects, feeds attribution) as declared in the Witness_Registry.
8. THE `docs/METHOD.md` SHALL use the words "power outage" and "blackout" only for results whose kind is `electrical` and for the name of the limit in criterion 3.
9. THE `docs/METHOD.md` SHALL state that the `routesIntactThreshold` was chosen after the fifteen routing ratios of the reference set were seen, and that it is kept for that reason and not re-derived.
10. THE `docs/METHOD.md` SHALL list together, in one place, every setting whose Setting_Kind is `assumption`.

### Requirement 30: Family declarations in the witness registry

**User Story:** As a maintainer, I want each family's block, detects flag and feeds-attribution flag declared once in the registry, so that the engine receives them as plain data and a missing declaration cannot compile.

#### Acceptance Criteria

1. THE Witness_Registry SHALL declare, for each Family, one Block id, one detects flag and one feeds-attribution flag, and THE registry type SHALL make all three mandatory.
2. THE Witness_Registry SHALL declare the nine Families, Blocks and flags listed in the Decisions section of this spec.
3. THE Witness_Registry SHALL place the signal `frequency` of energy-charts in the Family `grid-frequency`, and SHALL leave the other signals of energy-charts and Red Eléctrica in the Family `grid`.
4. THE registry test SHALL check that every Family named by a signal has a declaration, that no declaration is unused, and that each of the nine declarations equals the table of the Decisions section.
5. THE registry test SHALL check that every Internet_Dependent_Family has feeds attribution = no.
6. THE Witness_Registry SHALL hold, besides the three declarations of criterion 1, only these new fields: `baselineSlot` per Family, an evidence flag per signal, and the list of Zones served per frequency series. THE registry type SHALL make the three declarations of criterion 1 mandatory, and no other file in `packages/adapters` SHALL change for this spec.
7. THE Validator SHALL build the Witness_Descriptors of the Engine from the Witness_Registry and SHALL add no Block, detects flag or feeds-attribution flag of its own.
8. THE Witness_Registry SHALL declare for each Family a `baselineSlot` in seconds, with 3600 as the value of every Family except `radio`, and 300 for `radio`.
9. THE Witness_Registry SHALL mark each signal with a flag that says whether it gives evidence, and SHALL mark `Load` of energy-charts and `real` of Red Eléctrica as giving evidence and `Nuclear`, `Solar`, `Wind onshore`, `Fossil gas` and the other generation signals as not giving evidence.
10. THE Witness_Registry SHALL declare for each frequency series the Zones that it serves, which are the Zones of its synchronous area.
11. THE registry test SHALL check that `baselineSlot` is a positive divisor of 3600 for every Family, that only `radio` declares a value other than 3600, that the evidence flag is declared for every signal of the Family `grid`, and that every Zone served by a frequency series is a valid ISO 3166-1 alpha-2 code.
12. WHEN a Zone is not served by any frequency series, THE Engine SHALL give that Zone no frequency Evidence and SHALL not borrow the series of another area.

### Requirement 31: Earlier-week control fixtures

**User Story:** As a maintainer, I want the validator to pick up earlier-week controls by file name alone and to reproduce their reference figures, so that adding fixtures later needs no code change and the controls are part of the acceptance gate.

#### Acceptance Criteria

1. WHEN `npm run validate` runs, THE Validator SHALL look, for each Event and each K in 1, 2 and 3, for the files `fixtures/ioda/<event>/<CC>.minus<K>w.json` for each country `<CC>` listed for the Event, as the IODA files already are named.
2. WHEN `npm run validate` runs, THE Validator SHALL look, for each Event and each K in 1, 2 and 3, for the files `fixtures/ripe-atlas/<event>/connections.minus<K>w.json.gz` and `fixtures/ripe-atlas/<event>/probes.minus<K>w.json.gz`, both of which are required for each K.
3. THE Validator SHALL read a RIPE Atlas earlier-week file with the same adapter and the same format as the file of the Event window, and SHALL take its window as `[onset - K × 7 days - 5 h, onset - K × 7 days + 3 h)`.
4. THE Validator SHALL form the Earlier_Week_Control_Zones of RIPE Atlas from every country with at least 10 Connected probes in the file `probes.minus<K>w.json.gz` of that day, including the Affected_Zones of the Event, and SHALL mark each such Zone-window with whether the Zone is an Affected_Zone of the Event.
5. IF a file of this requirement is absent, THEN THE Validator SHALL report that Earlier_Week_Control as "not run", SHALL name the missing file, and SHALL not count it as passed.
6. IF `connections.minus<K>w.json.gz` is present and `probes.minus<K>w.json.gz` is absent, or the reverse, THEN THE Validator SHALL report that Earlier_Week_Control as "not run" and SHALL name the absent file.
7. WHEN a file of this requirement is present, THE Validator SHALL include its zone-hours in the count of Requirement 26 for the group (Calibration_Windows or Measurement_Windows) that Requirement 47 assigns to its week, with no change to the code of the Validator.
8. THE Validator SHALL report, for each Earlier_Week_Control that ran, the witnesses that it used.
9. WHEN the 39 earlier-week RIPE Atlas file pairs are present, THE Validator SHALL treat a "not run" for any of them as a failure of the acceptance gate and not as a normal state, because the files are committed.

### Requirement 32: Disagreement between Families is shown, not averaged away

**User Story:** As a reader, I want to see when Families disagree, so that the fused figure never hides a conflict between witnesses.

#### Acceptance Criteria

1. WHEN the Family_Dark_Share of two Detecting_Families of the same Zone and Bin differ by more than the disagreement threshold of the Detector_Settings, THE Engine SHALL list the disagreeing Families and their Family_Dark_Share figures in the zone result.
2. THE Engine SHALL compute the Fused_Dark_Share and its Dark_Share_Interval in the same way whether or not Families disagree, and SHALL not widen or narrow the interval to conceal a disagreement.
3. THE Validator SHALL write to the Scoreboard any disagreement reported under criterion 1 for the reference Events.

### Requirement 33: No hand-typed statistic

**User Story:** As a judge, I want every statistical figure in the Scoreboard and in the method document to come from a run of the Validator, so that no number is typed by hand.

#### Acceptance Criteria

1. THE Validator SHALL compute every figure that appears in `validation/scoreboard.json` and `validation/SCOREBOARD.md` by running the Engine and the Reference_Statistics over `fixtures/` and `reference/`, and SHALL write no figure that a human entered directly into those files.
2. THE `docs/METHOD.md` SHALL reference generated figures by the file and the field that holds them, and SHALL contain no statistical figure typed as a literal in its prose.
3. THE Validator SHALL fail with a non-zero exit code WHEN `validation/scoreboard.json` cannot be regenerated from `fixtures/` and `reference/` alone.

### Requirement 34: Red Eléctrica figures are not rescaled

**User Story:** As a reader of a Red Eléctrica figure, I want it shown exactly as published, so that it is never rescaled or relabelled into something else.

#### Acceptance Criteria

1. THE Engine SHALL return every Fact computed from a Red Eléctrica Observation with the `value` the source published, with no unit conversion and no rescaling.
2. THE Engine SHALL set the `sourceId` of a Fact computed from a Red Eléctrica Observation to the Red Eléctrica source id, and SHALL not relabel it under a different source.
3. THE Engine SHALL set `observedAt` of such a Fact from the Bin start time and SHALL take `retrievedAt` from the argument that carries the date of last update of the source, so that the Validator and the UI can show it beside the figure.

### Requirement 35: Every setting has a stated kind

**User Story:** As a statistician, I want every fixed number of the detector to say where it comes from, so that no number is a hidden guess.

#### Acceptance Criteria

1. THE Detector_Settings SHALL give every number a Setting_Kind of `derived`, `measured` or `assumption`.
2. THE Detector_Settings SHALL give every `derived` number the target and the formula that produce it.
3. THE Detector_Settings SHALL give every `measured` number the names of the committed files it was measured from and the script that measured it.
4. THE Detector_Settings SHALL give every `assumption` one sentence that states its meaning.
5. THE design document SHALL list every number of the Detector_Settings in one table with its Setting_Kind, and SHALL list the assumptions together after that table.
6. IF a number of the Detector_Settings has no Setting_Kind, THEN THE settings test SHALL fail and SHALL name that number.
7. IF a number of the Detector_Settings has the Setting_Kind `assumption` and no meaning sentence, THEN THE settings test SHALL fail and SHALL name that number.

### Requirement 36: Episode lifecycle

**User Story:** As an operator, I want a precise rule for when an outage is open in a zone, so that the baseline freeze, the dark-share memory cut and the attribution start all use the same moment.

#### Acceptance Criteria

1. WHEN the Level of a Zone first reaches `watch` and no Episode is open in that Zone, THE Engine SHALL open an Episode for that Zone at that Bin.
2. WHEN an Episode is open and P_Outage has been at least one half in at least one Bin since the Episode opened, and P_Outage falls below one half, THE Engine SHALL close the Episode at that Bin.
3. WHILE an Episode is open, THE Engine SHALL compute the peak of the Fused_Dark_Share since the Episode opened, for the Recovering_Label of Requirement 18.11.
4. WHEN an Episode has closed, THE Engine SHALL open no new Episode in that Zone until the Onset_Statistic has been below the Onset_Threshold in at least one Bin since the close.
5. THE Engine SHALL use the same opening and closing Bins for the freeze of Requirement 11.10, the memory cut of Requirement 15.14 and the start of the test of Requirement 19.21.
6. THE Engine SHALL return with every zone result whether an Episode is open and the Bin at which it opened.
7. WHEN an Episode is open and P_Outage has stayed below one half in every Bin since the Episode opened, and the Onset_Statistic has stayed below the Onset_Threshold for `episodeQuietBins` consecutive Bins (initial value 3, an assumption), THE Engine SHALL close the Episode at the last of those Bins.
8. THE Engine SHALL use the closing rules of criteria 2 and 7 for the same Episode without conflict: an Episode that has reached one half closes only by criterion 2, and an Episode that has not reached one half closes only by criterion 7.

### Requirement 37: Measured cadence floors

**User Story:** As a maintainer, I want the reporting cadence of each heartbeat source measured from the committed data and checked by a test, so that no cadence is read from prose.

#### Acceptance Criteria

1. THE repository SHALL contain a script that measures the Cadence_Floor of each heartbeat source from the committed fixtures of that source, and that writes the value into the Detector_Settings together with the names of the fixture files it came from.
2. THE settings test SHALL measure each Cadence_Floor again from the fixture files named in the Detector_Settings, and SHALL fail WHEN the measured value differs from the committed value.
3. THE Detector_Settings SHALL give every Cadence_Floor the Setting_Kind `measured`.
4. IF a fixture file named in the Detector_Settings for a Cadence_Floor is absent, THEN THE settings test SHALL fail and SHALL name that file.

### Requirement 38: Earlier-week reference statistics

**User Story:** As a validator, I want the probe statistic computed over the earlier-week windows as `reference/METHOD.md` describes, so that the control figures of `reference/earlier-weeks.json` are reproduced before the detector is trusted.

#### Acceptance Criteria

1. WHEN the files `connections.minus<K>w.json.gz` and `probes.minus<K>w.json.gz` of an Event are given for K in 1, 2 and 3, THE Reference_Statistics SHALL compute the probe statistic of Requirement 4 over `[onset - K × 7 days - 5 h, onset - K × 7 days + 3 h)` with the same 20-minute window, the same 5-minute step and the same tie rule.
2. THE Reference_Statistics SHALL take as zones of an earlier-week window every country with at least 10 probes with status Connected in the probe archive of that day, and SHALL include the Affected_Zones of the Event.
3. THE Reference_Statistics SHALL return for each Event and K the number of zones and `zoneHours` as zones × 8, and SHALL return `windows` as the number of zones over all Events and weeks and `zoneHours` as `windows × 8`.
4. THE Reference_Statistics SHALL return `p50`, `p90`, `p99` and `max` of the sorted peak shares of all earlier-week zones with the quantile rule of Requirement 7.3, each rounded to three decimals.
5. THE Reference_Statistics SHALL return for each of the eight rows of the settings table of Requirement 7.4 the number `falseAlarms` of earlier-week zones that meet the three conditions, and the number `ofWhichInAffectedCountries` of those that are Affected_Zones of the Event of that window.
6. THE Reference_Statistics SHALL return the list `affectedCountriesInEarlierWeeks` with, for each Event, K and Affected_Zone, its `probesConnected`, `peakDisconnected20min`, `peakShare`, `operatorsInPeak` and `peakWindowStartUtc`.
7. THE Reference_Statistics SHALL return the list `highestPeaks` of the 25 earlier-week zones with the highest peak share, ordered by share from the highest, then by Event, week and country in ascending order.
8. THE Validator SHALL require the counts, window starts and lists of this requirement to equal `reference/earlier-weeks.json` and the ratios to lie within 0.02 of it.
9. THE Validator SHALL not call a zone of `reference/earlier-weeks.json` a Control_Zone of Requirement 7, and SHALL keep the two sets apart in its output.
10. IF a file of an earlier-week pair is absent, THEN THE Validator SHALL report the figures that depend on it as "not run" under Requirement 31.5 and 31.6.

### Requirement 39: Second witness in the controls and the fetch script

**User Story:** As a statistician, I want the control zones to carry an independent second witness, so that false alarms can be measured at the level `confirmed`, which needs two independent blocks.

#### Acceptance Criteria

1. WHEN `npm run validate` runs, THE Validator SHALL look for the files `fixtures/ioda/<event>/controls.json` and `fixtures/ioda/<event>/controls.minus<K>w.json` for K in 1, 2 and 3 for each Event.
2. THE Validator SHALL read each of those files with the IODA adapter, which parses the series, and THE Validator (`scripts/validate/ioda-controls.ts`) SHALL choose the country of a Zone by its `entityCode`. THE IODA adapter SHALL not assign a series whose `entityCode` is not the Zone it was called for to that Zone, and SHALL return it as skipped with the reason `entity_mismatch` (a guard added by Task 2; its contract test uses a two-country payload).
3. THE Validator SHALL pair each Earlier_Week_Control_Zone and each Control_Zone with the IODA data of the same country code and the same window, so that a Zone with RIPE Atlas and IODA data has two independent Blocks.
4. WHEN a country is absent from a `controls` file, or a signal of a country is absent, THE Validator SHALL treat the value as missing and never as zero, and SHALL give the Family no Evidence for it.
5. WHERE a window of 2022 or 2023 carries fewer IODA signals per country than a later window, THE Validator SHALL treat each absent signal as missing and SHALL list the Families without data for that window.
6. THE repository SHALL keep the files of criterion 1 git-ignored, as the other files of `fixtures/ioda/`, and the Validator SHALL write no payload from them into any committed file.
7. WHEN `npm run fixtures:fetch` runs, THE `scripts/fixtures-fetch` script SHALL download each missing file of criterion 1 with one request per window, giving the country codes of that window joined by commas, which makes 52 requests for 13 Events and 4 windows.
8. THE `scripts/fixtures-fetch` script SHALL take the country codes of a window from the RIPE Atlas probe file of the same window, counting each country with at least 10 probes with status Connected.
9. THE `scripts/fixtures-fetch` script SHALL allow each request at least 120 seconds before it gives up, because one request takes about 30 seconds.
10. IF a request of criterion 7 fails, THEN THE `scripts/fixtures-fetch` script SHALL name the Event and window, SHALL go on with the other windows and SHALL exit with a non-zero code at the end.
11. IF a `controls` file is absent, THEN THE Validator SHALL report the figures that need it as "not run" and SHALL name the file, and THE Engine SHALL still give an answer from the Families that have data.

### Requirement 40: Honest scoreboard for the controls

**User Story:** As a judge, I want the control figures split by what could and could not be detected, so that a low false-alarm figure is not earned by controls that could never raise a `confirmed`.

#### Acceptance Criteria

1. THE Validator SHALL count Control_Zone hours by the number of independent Blocks with data (0, 1, 2 and more), where a Block has data in a Zone-window WHEN at least one of its Detecting_Families gives Evidence in at least one Bin of that window.
2. THE Validator SHALL count separately the Control_Zone hours of Zone-windows where a grid witness exists, which means an Evidence_Signal of the grid Family or a frequency series that serves the Zone has a value in at least one Bin.
3. THE Validator SHALL report false alarms by Level (`watch` and `confirmed`) and, for `confirmed`, by kind (`electrical`, `internet_disruption` and `undetermined`), each per 1,000 Control_Zone hours with the number of Control_Zone hours behind it.
4. THE Validator SHALL report the `confirmed` false-alarm figure a second time with only the Control_Zone hours of Zone-windows with two or more Blocks as its denominator, because a Zone-window with fewer Blocks cannot reach `confirmed`.
5. THE Validator SHALL define a false blackout alarm as a `confirmed` of kind `electrical` in a Control_Zone or an Earlier_Week_Control_Zone, and SHALL report their number.
6. WHEN no false alarm of a stratum is seen in `N` Control_Zone hours, THE Validator SHALL print the exact 95 % upper limit of Requirement 26.8 (`2.996 / N` per 1,000 Control_Zone hours) for that stratum.
7. THE Validator SHALL list in the Scoreboard every `confirmed` in a Control_Zone or an Earlier_Week_Control_Zone with its Event, week, country, whether the country is an Affected_Zone of the Event, the kind and the Block ids behind it.
8. THE Scoreboard SHALL state next to that list that nobody looked up what happened in those weeks and that an entry may be a real disruption.
9. THE Scoreboard SHALL carry a top-level object `headline` with at least: the status of the reference gate (`pass`, `fail` or `partial`), the Events detected out of 13 at `watch` and at `confirmed`, the false alarms per 1,000 Control_Zone hours by Level, the number of false blackout alarms, the median delay to `watch` and to `confirmed`, the hash of the Detector_Settings, the Control_Zone hours, the number of Events that have a grid witness, the calibration factor with the zone-hours, the crossings and the Baseline_Kind it rests on, and the statement of Requirement 26.28.
10. THE Validator SHALL write each number of the `headline` as a Fact under Requirement 26.15, with the unit and the certainty, and SHALL write the status and the hash as strings.
11. WHEN no Event is detected at a Level, THE Validator SHALL write the median delay of that Level as "not defined" and not as zero.
12. THE Validator SHALL write the same `headline` figures at the top of `validation/SCOREBOARD.md` in plain text.
13. THE Validator SHALL compute every figure of the `headline` from the Engine run and SHALL type none of them by hand.

### Requirement 41: The engine statistics export for the lab

**User Story:** As the agent that implements the engine, I want to compare the engine's value for one statistic with the reference target through the lab, so that I see the difference before the full validation runs.

#### Acceptance Criteria

1. THE Engine SHALL export from the package root a synchronous function `engineStatisticsFor(eventId, statistic)` that returns `{ kind, value }` or `undefined`, with `kind` one of `number`, `count`, `windowStart` and `list`, which is the shape `EngineStatisticValue` of `mcp/outage-lab/src/compare-tool.ts`.
2. WHEN `statistic` is the name that the `target` tool lists for an Event and a Zone in the form `<zone>.<name>` (for example `ES.peakShare`), THE Engine SHALL answer for that Zone.
3. WHEN `statistic` is a name with no zone prefix and exactly one Zone of the Event carries it, THE Engine SHALL answer for that Zone, and WHEN several Zones carry it, THE Engine SHALL return `undefined`.
4. THE Engine SHALL return `kind` `number` for a ratio or a share, `count` for an integer count, `windowStart` for a window start as epoch seconds or as an ISO 8601 string ending in `Z`, and `list` for a list in the order of the reference (sorted by country code).
5. IF the computed value is null, the Event or the name is unknown, or the name belongs to `iberia2025OtherWitnesses`, THEN THE Engine SHALL return `undefined`, because the lab answers `no-engine-value` for it.
6. THE Engine SHALL answer from a generated data module, the Engine_Statistics_Table, and SHALL read no file, because the Engine is pure and `engineStatisticsFor` takes no data argument.
7. THE Validator SHALL write the Engine_Statistics_Table, with a header that names the script and the input files, from values that the Reference_Statistics returned in that run, and SHALL write into it no value that it read from `reference/`.
8. THE Validator SHALL write into the Engine_Statistics_Table every statistic that it computed, including one that does not match the reference, and SHALL omit a statistic that it could not compute because a fixture is absent.
9. THE Validator test SHALL change one value in a copy of `reference/` and SHALL check that the Engine_Statistics_Table does not change.
10. THE Engine_Statistics_Table SHALL be a data-only module with no side effect, imported only by `engineStatisticsFor`, so that an application that does not call that function does not need it.
11. THE design document SHALL state the byte size of the Engine_Statistics_Table and how a Worker or browser bundle that imports the Engine leaves it out.
12. THE Engine SHALL leave `mcp/outage-lab/src/compare-tool.ts` unchanged, and SHALL change in `mcp/outage-lab` only the two tests of the group "not-built-yet answers on the real repository state" in `mcp/outage-lab/src/server.test.ts` and the first test of the group "compare with the real repository" in `mcp/outage-lab/src/compare-tool.test.ts` (around line 64), which also expects `not-built-yet`.
13. WHEN the export and `validation/scoreboard.json` both exist, THE task that adds them SHALL update the two tests of `server.test.ts` so that `compare` answers `ok` for `iberia` and `peakShare` and `scoreboard` answers `ok` with the `headline`, SHALL change the test of `compare-tool.test.ts` so that it mocks the module `@flatline/engine` with `vi.doMock` (the `fakeEngine` pattern of that file) and keeps the `not-built-yet` state under test, and SHALL leave the other `not-built-yet` states tested by the tests that use a filtered repository.
14. THE Validator (`npm run validate`) SHALL be the gate for the statistics, with counts, window starts, timestamps, lists, and values in seconds, hertz and megawatts equal to the reference as Requirement 10.3 requires, and THE `compare` tool of the lab SHALL be a fast check that MAY apply the 0.02 tolerance to every numeric value that is not a count.
15. THE Validator test SHALL check that, for every name that the `target` tool lists for an Event and for which the Engine returns a value, the pass result of `compare` equals the result of the Validator for the same statistic wherever the Engine value equals the reference value, so that the scoreboard and the lab agree on pass or fail for equal values.
16. THE Vitest configuration SHALL resolve `@flatline/engine` to `packages/engine/src/index.ts`, so that no test depends on `packages/engine/dist`, and THE start script of the lab server (`npm run mcp`) SHALL build the Engine first, because Node runs the server outside Vitest and resolves `@flatline/engine` through `packages/engine/dist/index.js`.

### Requirement 42: Grid demand and frequency evidence

**User Story:** As a statistician, I want only the demand series weighed, and the frequency read in both directions, so that generation by fuel is shown and not counted and a frequency swing in either direction counts for a power cause.

#### Acceptance Criteria

1. THE Engine SHALL compute Evidence and Attribution_Weight only from the Evidence_Signals of the grid Family, which are `Load` of energy-charts and `real` of Red Eléctrica, and SHALL show `Nuclear`, `Solar`, `Wind onshore` and `Fossil gas` in the zone result without weighing them.
2. WHERE a Zone has two demand series, THE Engine SHALL give them equal weights inside the Block under Requirement 18.12.
3. THE Engine SHALL compute the Evidence of a frequency series for a standardised innovation `z` as `ln(½ (exp(E(z)) + exp(E(-z))))`, where `E` is the Evidence of Requirement 14.3 with the Drop_Scale `D`, so that the Evidence is the same for `z` and `-z`.
4. THE Engine SHALL test the frequency Evidence against the hand-computed values for `D = 10`: `-2.077` for `z = 0` and `5.923` for `z = 4` and for `z = -4`, each to three decimals.
5. THE Engine SHALL feed the frequency Evidence to the attribution test only, and SHALL not feed it to the Evidence of a Block, to the CUSUM, to P_Outage, to the Dark_Share or to the Level.
6. THE Engine SHALL serve each Zone that the registry lists for a frequency series with the Evidence of that series, so that one series serves every Zone of its synchronous area.
7. WHEN a frequency value is missing or its Baseline_Spread is zero in a Bin, THE Engine SHALL add zero to the test for that Bin.
8. THE design document SHALL state how a series sampled faster than one Bin becomes one value per Bin for the demand and frequency Evidence, and SHALL give that rule with a hand-computed example.

### Requirement 43: Baseline slot and its storage

**User Story:** As an operator with a small state budget, I want to know how many baseline numbers each Zone stores, so that the shorter slot of the radio Family is a stated cost.

#### Acceptance Criteria

1. THE Engine SHALL count the Baseline_Slots of a week in UTC from Monday 00:00 as `168 × 3600 ÷ baselineSlot`, with `baselineSlot` in seconds.
2. THE Engine SHALL store for each Baseline_Slot of a Family and Zone one median and one spread.
3. THE design document SHALL state the number of baseline numbers stored per Zone and Family for a Family with a one-hour slot and for the radio Family with a five-minute slot, as a formula and as a value, and SHALL state whether the state of a Zone with all nine Families stays inside the state budget that design sets.
4. WHERE the radio Family has fewer than two earlier weeks, THE Engine SHALL use the Same_Day_Baseline and SHALL report the Baseline_Kind `same_day`.
5. THE Engine SHALL test that a Family with a five-minute slot and a Family with a one-hour slot give the same Evidence for an Observation in a Zone where the baseline is constant across the hour.

### Requirement 44: Look at real data before writing each statistic

**User Story:** As the user, I want the agent to look at the real data window and the reference target before it writes a statistic, so that each statistic is written against what the data holds.

#### Acceptance Criteria

1. WHEN a task implements a Reference_Statistic of Requirements 4 to 9 or 38, THE implementing agent SHALL call the Outage_Lab tools `window` and `target` for an Event of that statistic before it writes the statistic.
2. WHEN a task implements a detector piece that reads a Witness, THE implementing agent SHALL call the Outage_Lab tool `window` for at least one Event of that Witness before it writes the piece.
3. WHEN a task has implemented a Reference_Statistic and `engineStatisticsFor` answers for it, THE implementing agent SHALL call the Outage_Lab tool `compare` for that statistic and SHALL record the result.
4. THE Task_Report of each task of criteria 1 to 3 SHALL list each Outage_Lab call made, with its arguments, and what the call showed.
5. IF the Outage_Lab is not available while a task runs, THEN THE Task_Report SHALL say so and SHALL name the files that the agent read instead.

### Requirement 45: Grid witnesses of other Events

**User Story:** As a maintainer, I want grid fixtures of other Events to be picked up by file name alone, so that adding them changes no code and the scoreboard says how many Events can tell electrical from internet.

#### Acceptance Criteria

1. WHEN `npm run validate` runs, THE Validator SHALL look for `fixtures/energy-charts/<event>/public_power.<cc>.json`, `fixtures/energy-charts/<event>/frequency.json` and `fixtures/ree/<event>/demand.json` for each Event, and SHALL find them by name with no code change for a new Event.
2. THE Validator SHALL take the Zone of a `public_power.<cc>.json` file from the country code `<cc>` in its name, written in upper case as an ISO 3166-1 alpha-2 code.
3. WHERE an Event has no grid witness, THE Engine SHALL keep the kind of its Episodes at `undetermined` under Requirement 19.7.
4. THE Validator SHALL report in the Scoreboard the number of Events that have a grid witness and their ids, and SHALL report the attribution figures of Requirement 26.5 split by Events with and without one.
5. WHERE a grid fixture of an Event other than Iberia is present, THE Validator SHALL use it for the detector run and for attribution, and SHALL compare it with no figure of `reference/`, because the reference holds grid figures for Iberia only.

### Requirement 46: Scratch files stay in the cache folder

**User Story:** As a maintainer, I want scratch files to live in one ignored place, so that the repository root holds only what belongs to the product.

#### Acceptance Criteria

1. THE repository SHALL hold scratch files only inside `.cache/`.
2. THE task list of this spec SHALL contain a task that deletes `a.mjs` and `t1.mjs` from the repository root.
3. IF a file with the extension `.mjs` exists at the repository root, THEN THE lint test of `scripts/` SHALL fail and SHALL name that file.

### Requirement 47: Calibration and measurement never share windows

**User Story:** As a statistician, I want the threshold calibrated on different windows from those where false alarms are reported, so that the false-alarm figure is not fitted to itself.

#### Acceptance Criteria

1. THE Validator SHALL use as Calibration_Windows the Earlier_Week_Control windows of weeks 2 and 3 of every Event, and SHALL use as Measurement_Windows the Event windows and the Earlier_Week_Control windows of week 1.
2. THE Validator SHALL derive the calibration factor of Requirement 17.3 from the Calibration_Windows only.
3. THE Validator SHALL report false alarms and Control_Zone hours on the Measurement_Windows only, and SHALL report the Calibration_Windows and their zone-hours separately.
4. THE Validator SHALL print in the Scoreboard the list of Calibration_Windows and the list of Measurement_Windows, each with Event, week and zone-hours.
5. THE Validator test SHALL fail WHEN a window appears in both lists.
6. THE Validator SHALL report the false alarms of the Earlier_Week_Control_Zones that are Affected_Zones of the Event of that window separately, and SHALL include them in the total, as `reference/earlier-weeks.json` does.
7. IF a Calibration_Window cannot be read, THEN THE Validator SHALL report the calibrated figures as "not run", SHALL name the missing file and SHALL not substitute a factor.
8. THE Validator SHALL record in the Detector_Settings the factor, the Calibration_Windows it came from and the hash of the settings before any measurement, under Requirement 25.12.
