# Method

This document explains how the detection engine in `packages/engine` works, what it assumes, and what it cannot tell. It is written for a technical reader who wants to judge the claims.

## How to read the figures

This document contains no statistical figure that the scoreboard computes. Wherever a figure matters, the text names the file and the field that holds it, in the form `file#field.path`. Two files are cited:

- `validation/scoreboard.json` is written by `npm run validate`. Every figure in it is computed by running the engine and the reference statistics over `fixtures/` and `reference/`. Nothing in it is typed by hand. `validation/SCOREBOARD.md` prints the same figures as text.
- `packages/engine/src/settings/detector-settings.json` holds every fixed number of the detector, each with its kind. A setting is cited by its field in that file, as `settings.<name>`, for example `settings.routesIntactThreshold`.

A test, `scripts/validate/method-doc.test.ts`, reads this document and the scoreboard. It fails if the prose types a number that the scoreboard holds, if a cited field does not exist, if a setting is missing from the tables below or listed under the wrong kind, or if the words for a power failure are used in a sentence about a kind that is not electrical.

Mathematical constants and the names of the formulas are not scoreboard figures. They appear in code spans and blocks.

## Words and kinds

A confirmed disruption carries a kind from the attribution test: `electrical`, `internet_disruption` or `undetermined`. The words "power outage" and "blackout" are used only for a result whose kind is `electrical`, and for the name of a limit in the section on what the engine cannot tell. For any other kind the output says disruption, with "internet" or "cause undetermined".

## Witnesses, families and blocks

A witness is a population of devices or a signal tied to a zone. A family is a group of signals whose evidence is computed together. A block is a group of families whose measurement errors are correlated, because they share measurement infrastructure or the same underlying data. Two families that go quiet for the same real cause are not one block for that reason: that is what independent witnesses are for.

The table is the declaration of the witness registry (`packages/adapters/src/registry/witness-registry.ts`). The scoreboard repeats it in `validation/scoreboard.json#detector.blockMap`.

| Family                | Block             | Detects | Feeds attribution |
| --------------------- | ----------------- | ------- | ----------------- |
| `ripe-atlas-probes`   | `atlas`           | yes     | no                |
| `ioda-active-probing` | `ioda`            | yes     | no                |
| `ioda-telescope`      | `ioda`            | yes     | no                |
| `ioda-search-traffic` | `ioda`            | yes     | no                |
| `routing`             | `routing`         | no      | yes               |
| `citizen-sensors`     | `citizen-sensors` | yes     | no                |
| `radio`               | `radio`           | yes     | no                |
| `grid`                | `grid-operator`   | yes     | yes               |
| `grid-frequency`      | `grid-frequency`  | no      | yes               |

Why the flags are what they are:

- Only families that detect feed the evidence, the onset statistic, the hidden Markov model, the dark share and the levels.
- Routing does not detect, because routes can stay intact through a national failure of the grid. Routes tell the kind of failure and do not detect it.
- Grid frequency does not detect, because one frequency series serves every zone of a synchronous area and is not tied to one zone.
- A family needs the internet to speak when its signal exists only while its devices have connectivity. Every such family is declared with feeds attribution set to no, so that its silence cannot move the attribution. The registry test asserts this for the probes, the three IODA families, the citizen sensors and the radio receivers.
- Of the grid family only the demand series give evidence: `Load` of energy-charts and `real` of Red Eléctrica. Generation by fuel is shown and not weighed, because a plant can stop for reasons that are not a failure of the grid. The registry marks the signals that give evidence with a per-signal flag.

The engine receives these declarations as plain data. The validator builds the descriptors from the registry and adds no block or flag of its own. A family with no declared block is an input error and is not a block of its own.

## Conventions the pieces share

- Time is UTC epoch seconds in data. A bin is five minutes, as in `packages/engine/src/settings/detector-settings.json#settings.transitionIn`, whose formula states the bins per year.
- A value that the source did not publish is missing, never zero. A missing value adds no evidence.
- A stale or unreachable source adds no evidence. An unreachable source is not evidence of an outage.
- Every recursion has constant cost and constant memory per update. The engine is pure: time and data are arguments.
- Every figure the engine returns is a fact with a value, a unit, a source id, an observation time, a retrieval time and a certainty label: `official`, `measured`, `inferred` or `reference`.

## The nine pieces

Each piece has one job. A piece that repeats the job of another is not added. Every fixed number is derived from a stated target, measured from committed data, or a stated assumption, and lives in the settings file (see the settings section).

### Piece 1: Baseline

Input: the history of one family in one zone, by slot of the week. Output: a median and a robust spread of what is normal for that slot, the kind of baseline used and the number of weeks behind it.

The slot is one hour, and a family may declare a shorter one in the registry. Only the radio receivers do, because their counts dip at the top of every hour and the dip must be compared with the same dip (`settings.baselineSlot`). The baseline uses at most `settings.baselineWeeksMax` earlier weeks of that slot. History is never invented: with fewer than `settings.baselineMinWeeks` earlier weeks the baseline is the same-day window of the reference method, which needs at least `settings.sameDayMinBins` non-null bins. The output names which baseline was used. The median absolute deviation (MAD) is scaled to a standard deviation. For a level family the spread has a between-week part and a within-slot part, and the between-week part is widened for the small number of weeks behind its median.

```
s_between = 1.4826 × MAD of the weekly slot medians
s_within  = 1.4826 × median of the weekly slot MADs
s = sqrt( (widen(w) × s_between)² + s_within² )
widen(w) = sqrt((1 + π / (2w)) / (1 + π / 16))
p0 = (silent + 0.5) / (devices + 1)       Jeffreys estimate, both counts summed over the baseline bins
```

`p0` has no clamp and no floor. It is pooled per family and zone. A level signal with a baseline spread of zero gives no evidence for that bin and is listed as having no spread.

Assumption: the same slot of earlier weeks is a fair picture of now. The same-day window cannot see the weekly cycle, so a family on that baseline is less specific.

### Piece 2: Fleet drift

Input: the observed size of a device family per bin. Output: a smoothed fleet size, used to divide the weekly values of piece 1 so that the baseline follows the fleet and not the calendar.

```
F ← F + λ (S − F)          no episode open
F ← F                       an episode open
λ = 1 − 2^(−1 / (fleetDriftHalfLifeWeeks × bins per week))
```

The estimate is frozen while an episode is open, so that an outage is never learnt as a smaller fleet. Level families have no fleet. Assumption: `settings.fleetDriftHalfLifeWeeks`, the time in which half of a true change in fleet size is followed.

### Piece 3: Evidence

Input: for a device family, `k` silent of `n` expected and the baseline rate `p0`; for a level family, a value and its baseline. Output: a log-likelihood ratio of "outage" against "normal" per family and bin. It never falls when silence rises.

Device families. Under normal conditions each of `n` devices is silent with probability `p0`. Under an outage the dark share `d` is unknown and uniform between zero and one, on top of the baseline, so a device is silent with probability `p0 + d (1 − p0)`. Integrating `d` out gives

```
P(k | outage) = (1 − I(p0; k + 1, n − k + 1)) / ((n + 1) (1 − p0))
E = ln P(k | outage) − ln Binomial(k; n, p0)
```

where `I` is the regularised incomplete beta function. With `p0 = 0` the first line is exactly `1 / (n + 1)`, and with `k = 0` the evidence is `−ln(n + 1)` for every `p0`. A small `n` gives weak evidence by construction. Fewer silent devices than usual is evidence against an outage. The numerical tolerance and iteration limit of `I` are `settings.incompleteBetaTolerance` and `settings.incompleteBetaMaxIterations`; they are numerical, not statistical.

A heartbeat device (citizen sensor, radio receiver) never reports "down". It is silent once the time since its last report exceeds `settings.silenceMargin` times its usual interval. The usual interval is the median of the last `settings.gapRingSize` gaps and never below the measured cadence of its source (`settings.cadenceFloor.sensor-community`, `settings.cadenceFloor.wspr`). A device with fewer than `settings.knownRhythmMinGaps` gaps has no known rhythm and is not counted in `n`. A bin made of several samples is used only with the coverage of `settings.binMinCoverage`.

Level families (grid demand). The value is converted to a deviation from the baseline median in units of the baseline spread, `z`-scored by a local-level Kalman filter:

```
predict:  P⁻ = P + q                  q = levelProcessNoise
innovation: ν = x − m,  S = P⁻ + r    r = 1 − √q   (steady-state S = 1)
z = ν / √S
```

Under an outage the value drops by an unknown amount, uniform between zero and a scale `D` (`settings.levelDropScale`) in spread units. `D` shapes the outage hypothesis and does not cap the evidence. For a standardised innovation `z`:

```
E = z² / 2 + ln(√(2π) / D) + ln(Φ(z + D) − Φ(z))
```

The difference of the two `Φ` values is computed without cancellation in both tails. A rise is evidence against an outage. An innovation beyond the gate `settings.innovationGate` does not correct the filter, so that an outage is never learnt as normal. While an episode is open the filter is frozen: it neither corrects nor grows less sure (D35). With no episode open, a level that stays beyond the gate lets the variance grow until the filter corrects again, which is right for a change that is not an outage (D53).

### Piece 4: Dark share per family

Input: the `k / n` of a device family over recent bins. Output: a mean, a variance and an interval of the share of devices that are dark, per family.

```
s̄ = mean of the last M observed shares since the last cut        M = darkShareWindowBins
α = 0.5 + n s̄,   β = 0.5 + n (1 − s̄)
mean = α / (n + 1),   var = α β / ((n + 1)² (n + 2))
```

`α + β = n + 1`, so consecutive bins that look at the same devices never claim more than one look at the fleet. The Jeffreys prior is added at every bin and never forgotten. With three devices and none silent the mean stays at one eighth and the standard deviation stays well above zero, however many bins repeat, so the share is never "zero for certain". The window length is the largest for which a full-outage step takes the mean above one half within three bins for every `n`. The memory is cut when an episode opens or closes. This is the only place where memory over time lives (D24, D28).

The interval runs from `settings.intervalLowerQuantile` to `settings.intervalUpperQuantile` of the Beta distribution with the same mean and variance. When the mean and variance fit no Beta, the interval is the whole range from zero to one and the output says so. The interval is widened until it contains the estimate, and a field says when that happened (D11).

### Piece 5: Late data

Input: an observation that arrives after its bin. Output: the corrected state, with figures inside the window marked provisional.

The engine keeps the observations of the last `settings.lateWindowBins` bins per zone and a copy of the state at the start of that window. A late observation corrects its own bin and the recursions are replayed from the copy. An observation older than the window is refused as too late, not replayed. One mechanism serves every piece, which is why the other pieces need no smoothing pass (D30).

### Piece 6: Onset

Input: the evidence of piece 3 per detecting family and bin, on the time of the data and not on the time of arrival. Output: the onset statistic of the zone and the onset bin.

```
cusum ← min(cap, max(0, cusum + E))          no drift term
cap = 2 × (uncalibrated onset threshold)
block statistic = Σ wᵢ cusumᵢ                 weights of piece 7, summing to one
onset statistic = Σ over blocks of block statistic
```

There is no drift term, because the evidence of piece 3 already falls under normal conditions. Constant evidence grows the sum by exactly that evidence per bin until the cap (D25). A family that stands alone in its block is enough to cross the threshold. Inside a block of several families, one of them alone may not be, because its block-mates measure the same thing and see nothing. That is the dilution of D44, accepted and described in the section on known weaknesses.

The threshold comes from the false-alarm target and is not tuned by eye:

```
thr = ln(bins per day × zones ÷ false alarms allowed per day)   zones cancel
raised threshold = thr × calibration factor
```

`settings.falseAlarmTarget` states the target as zone-hours per allowed false alarm. `settings.onsetThreshold` holds `thr`. `settings.onsetCalibrationFactor` is the factor, measured from the earlier-week control windows of weeks two and three only. The onset is the earliest time at which a contributing family last stood at zero.

### Piece 7: P(outage)

Input: the zone evidence of the bin. Output: the probability that an outage is under way.

A two-state hidden Markov model (normal, outage) runs forward over the evidence. Its likelihood ratio of the two states is exactly `exp(E)` for the zone evidence `E`. No emission weight is typed. The transition probabilities follow from two stated quantities: `settings.outagesPerZoneYear` and `settings.expectedOutageHours` give `settings.transitionIn` and `settings.transitionOut` (D26). With no evidence the model settles at the stationary distribution of its transition matrix.

Evidence adds across independent blocks. Inside a block it is a weighted mean with weights proportional to the devices expected, adding up to one. A family with no devices expected gets zero weight while another family of the block has some, and when none has any, the weights are equal (D20). Weights are shared with piece 6 so that the two agree. P(outage) is a point probability and carries no interval. "Recovering" is a label, not a state.

### Piece 8: Attribution

Input: the evidence of the families that feed attribution, from the opening of the episode. Output: `electrical`, `internet_disruption` or `undetermined`, with the minute at which it was given.

A sequential probability ratio test between "power" and "internet only" starts at zero when an episode opens. The thresholds are Wald's, from `settings.sprtAlpha` and `settings.sprtBeta` (`settings.sprtUpper`, `settings.sprtLower`).

- Under "internet only" the grid is normal. For grid demand the weight of a bin is therefore that family's own evidence of a drop against its baseline (D27). A drop that persists is measured again in every bin, so its evidence adds bin by bin (D37).
- Grid frequency moves either way when a grid loses load or generation, so its alternative is two-sided, and one frequency series serves every zone of its synchronous area (D43).
- A yes-or-no observation with no baseline, such as routes staying intact, has a weight from counts in the reference set with the Jeffreys prior `settings.attributionJeffreysPrior`, and one half where no reference case exists. Routes count once per episode, never once per bin (D13, D37). Routes are intact when the minimum of the window stays above `settings.routesIntactThreshold`.
- The silence of a witness that needs the internet to speak weighs zero here.
- A bin with no usable grid value adds zero.
- The answer is fixed at the first threshold crossed, and the statistic is frozen there until the episode closes (D41). Only late data inside the late window can correct it, through the replay of piece 5. While the statistic sits between its thresholds the answer is `undetermined`. There is no fourth answer.

### Piece 9: Fused dark share

Input: the family estimates of piece 4 for one bin. Output: a dark share with an interval. It keeps no memory of its own (D28).

Each family is a measurement with the mean and variance of piece 4, never the raw `k / n`. Across independent blocks information adds. Inside a block the estimates are averaged with weights that add up to one, larger for the family with the smaller variance:

```
mean_block = Σ wᵢ mᵢ,   w ∝ 1 / varᵢ
σ_block = Σ wᵢ σᵢ                      (settings.fusionVarianceRule)
precision_zone = Σ over blocks of 1 / σ_block²
```

The interval of the fused share is never narrower than the best family of its block. Families whose means differ by more than `settings.disagreementThreshold` are shown as disagreeing. Disagreement is shown and never averaged away.

## Levels, episodes, magnitude and hindsight

- Watch. The onset statistic crosses its raised threshold upward. One block is enough.
- Confirmed. In addition to watch, at least two independent blocks each stand above the block threshold `ln(1 ÷ blockErrorRate)` (`settings.blockThreshold`, `settings.blockErrorRate`). A zone with data from one block cannot reach confirmed. Only confirmed raises an alert, and every alert names its kind.
- Episode. An episode opens at the first watch. It closes when P(outage) falls below one half after having reached it. If it never reached one half, it closes when the onset statistic has stayed below its threshold for `settings.episodeQuietBins` bins (D40). A new episode in the same zone needs the onset statistic to fall below the threshold first. The freeze of pieces 2 and 3, the memory cut of piece 4 and the start of piece 8 all use the same opening and closing bins.
- Recovering. An open episode is labelled recovering once its fused dark share has fallen below half of its peak. The engine says whether recovery has started and what share has come back, and never when power will return.
- Magnitude. The log10 of person-hours affected, with an interval that is the image of the dark-share interval. It needs a population. Without an official figure it is labelled uncalibrated, and the scoreboard says whether it was computed (`validation/scoreboard.json#detector.magnitude.present`, with its reasons in `validation/scoreboard.json#detector.magnitude.reasons`). No customer count is ever returned.
- Hindsight. After an episode has closed and every late observation is in, the hindsight curve is the same computation run again from the first bin of the episode. It is labelled hindsight and never replaces what was published in real time. There is no separate smoother (D30).

## Settings

Every number of the detector is in `packages/engine/src/settings/detector-settings.json`, with a kind. The value of a setting is read from that file under `settings.<name>.value` and is not repeated here. The settings hash is in `validation/scoreboard.json#settingsHash` and ties a scoreboard to the settings that produced it. The kinds are:

- `derived`: follows from a stated target by a stated formula, which the file gives.
- `measured`: measured from committed files by a script, and the file names both.
- `assumption`: a stated guess with its meaning in one sentence. No measurement decides it.

The table gives, for each setting, its kind and the reason for its initial value. The meaning sentence of an assumption is in the file under `settings.<name>.meaning`.

| Setting                            | Kind       | Reason for the initial value                                                                                                    |
| ---------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `baselineWeeksMax`                 | assumption | Older weeks are taken as no longer representative.                                                                              |
| `baselineMinWeeks`                 | derived    | The minimum for a non-degenerate MAD. Below it the same-day window governs.                                                     |
| `sameDayMinBins`                   | assumption | The smallest sample whose MAD is the mean of two central deviations. It is the same floor as `knownRhythmMinGaps`.              |
| `sameDayMinCoverage`               | assumption | A level witness counts a same-day baseline only when its points cover half of the window, not a few consecutive points.         |
| `fleetDriftHalfLifeWeeks`          | assumption | Follows a true change of fleet size within about a month.                                                                       |
| `gapRingSize`                      | assumption | Enough gaps to track a drifting cadence without over-weighting one recent gap.                                                  |
| `knownRhythmMinGaps`               | assumption | The same small-sample floor as `sameDayMinBins`.                                                                                |
| `silenceMargin`                    | assumption | A heartbeat device is silent once it is overdue by a few of its own usual intervals.                                            |
| `cadenceFloor.sensor-community`    | measured   | Measured from the committed sensor fixtures by `scripts/measure-cadence.ts`. No cadence is read from prose.                     |
| `cadenceFloor.wspr`                | measured   | Measured from the committed radio fixtures by the same script.                                                                  |
| `levelProcessNoise`                | assumption | Half of a one-bin move of the true level is taken as real and half as noise.                                                    |
| `levelMeasurementNoise`            | derived    | Makes the steady-state innovation variance equal one, so `z` has the scale of one spread unit.                                  |
| `innovationGate`                   | assumption | A normal innovation rarely exceeds it, so one beyond it is treated as a possible outage.                                        |
| `levelDropScale`                   | assumption | Wide enough to cover a national-scale drop. It shapes the likelihood and does not cap the evidence.                             |
| `episodeQuietBins`                 | assumption | The quiet time after which an episode that never reached one half is closed.                                                    |
| `fusionVarianceRule`               | assumption | Correlated families are never counted as independent and a block is never narrower than its best family.                        |
| `binMinCoverage`                   | assumption | A bin built from several samples needs most of them.                                                                            |
| `baselineSlot`                     | assumption | One hour by default. Only the radio receivers change inside the hour, so only they use a shorter slot.                          |
| `blockThreshold`                   | derived    | `ln(1 ÷ blockErrorRate)`.                                                                                                       |
| `transitionIn`                     | derived    | `outagesPerZoneYear` divided by the bins per year.                                                                              |
| `transitionOut`                    | derived    | The reciprocal of `expectedOutageHours` expressed in bins.                                                                      |
| `sprtUpper`                        | derived    | Wald's upper threshold from `sprtAlpha` and `sprtBeta`.                                                                         |
| `sprtLower`                        | derived    | Wald's lower threshold from the same two.                                                                                       |
| `darkShareWindowBins`              | assumption | The largest window for which a full-outage step takes the mean above one half within three bins for every `n`.                  |
| `lateWindowBins`                   | assumption | An observation more than one hour late is rare enough to be refused.                                                            |
| `falseAlarmTarget`                 | assumption | The stated product target. No measurement says how many false alarms are tolerable.                                             |
| `onsetThreshold`                   | derived    | `ln(bins per day × zones ÷ false alarms allowed per day)`, before the calibration factor.                                       |
| `onsetCalibrationFactor`           | measured   | `max(1, empirical threshold ÷ threshold)` from the earlier-week windows of weeks two and three. See the section on calibration. |
| `onsetThresholdCalibrationWindows` | measured   | The event and week windows that fixed the factor.                                                                               |
| `blockErrorRate`                   | assumption | The tolerated chance that one block stands above its threshold by noise alone.                                                  |
| `outagesPerZoneYear`               | assumption | The base rate of reference-size events per zone.                                                                                |
| `expectedOutageHours`              | assumption | The expected length of an outage once it starts.                                                                                |
| `intervalLowerQuantile`            | assumption | The lower end of the stated coverage of a dark-share interval.                                                                  |
| `intervalUpperQuantile`            | assumption | The upper end of the same interval.                                                                                             |
| `incompleteBetaTolerance`          | assumption | A numerical stopping tolerance, not a statistical claim.                                                                        |
| `incompleteBetaMaxIterations`      | assumption | Exceeding it is an error and never a silent truncation.                                                                         |
| `routesIntactThreshold`            | assumption | Chosen after the routing ratios of the reference set were seen. See the section on known weaknesses.                            |
| `attributionJeffreysPrior`         | derived    | The Jeffreys prior of a rate with no data, used where no reference case exists.                                                 |
| `sprtAlpha`                        | assumption | The tolerated false-positive rate of attribution. The reference set has no internet-only event to measure it.                   |
| `sprtBeta`                         | assumption | The tolerated false-negative rate of attribution, with the same limit.                                                          |
| `disagreementThreshold`            | assumption | Not measured from any fixture.                                                                                                  |

### The assumptions together

The settings file lists the assumptions in its field `assumptions`. They are, in that order:

- `baselineWeeksMax`
- `sameDayMinBins`
- `sameDayMinCoverage`
- `fleetDriftHalfLifeWeeks`
- `gapRingSize`
- `knownRhythmMinGaps`
- `silenceMargin`
- `levelProcessNoise`
- `innovationGate`
- `levelDropScale`
- `episodeQuietBins`
- `fusionVarianceRule`
- `binMinCoverage`
- `baselineSlot`
- `darkShareWindowBins`
- `lateWindowBins`
- `falseAlarmTarget`
- `blockErrorRate`
- `outagesPerZoneYear`
- `expectedOutageHours`
- `intervalLowerQuantile`
- `intervalUpperQuantile`
- `incompleteBetaTolerance`
- `incompleteBetaMaxIterations`
- `routesIntactThreshold`
- `sprtAlpha`
- `sprtBeta`
- `disagreementThreshold`

Because each is a stated assumption, changing one means re-running `npm run validate` and committing the new scoreboard. Thresholds are fixed before measuring.

## Decisions and their reasons

These are the decisions of the specification, `.kiro/specs/detection-engine/requirements.md`, each with its reason. Where a later decision replaces an earlier one, the earlier one says so. The first group came from the first version, D17 to D32 from the revision after the method was rewritten, D33 to D52 from the revision that added the earlier-week fixtures, the honest controls and the lab tools, and D53 to D58 align the requirements with the design. D59 came last.

- **D1. Placement of the reference statistics.** They are pure functions in the engine over input types that the engine declares itself. The wiring from adapters stays in `scripts/validate`. Reason: the engine imports nothing from adapters, so it runs unchanged in Node, a Worker and a browser.
- **D2. Families, blocks and markers.** Each family declares its block, whether it detects and whether it feeds attribution, and the registry type makes all three mandatory. Reason: a missing declaration must not compile, and a family with no block must not become a block of its own, which would count correlated witnesses as independent. Confirmed carries a kind, and the scoreboard records the kind and the minute it was given.
- **D3. Baseline cold start.** With fewer than the minimum weeks the same-day window of the reference method is used, and the output names the baseline kind and the weeks behind it. Reason: history is never invented. The scoreboard splits its figures by baseline kind.
- **D4. P(outage) has no interval.** Intervals belong to the dark share and the magnitude. Reason: the probability is a point probability of a hypothesis, and a second layer of uncertainty about it has no stated meaning. Its certainty is shown by the level and the provisional flag.
- **D5. Heartbeat device silence.** A device is silent once overdue by a margin of its own usual interval, from a small ring of gaps and never below the cadence of its source. A device with too few gaps is not counted. Reason: a heartbeat device never says "down", and each device must be judged against its own rhythm. The reference heartbeat statistic stays as written for the gate, and the scoreboard compares both on the Iberian event.
- **D6. A detector other than the nine pieces.** Closed by D21.
- **D7. False-alarm target.** One false alarm per a stated number of control zone-hours, in `settings.falseAlarmTarget`. Reason: a product target, stated before measuring. The reporting unit stays per thousand zone-hours.
- **D8. Earlier-week controls.** Where the fixtures of an earlier week are missing the comparison is "not run". Revised by D33: the files are committed.
- **D9. Approved as written.** The tolerances, the hand measurements outside the gate, no magnitude without a population, the partial run, the Node benchmark as a labelled proxy, the JSON round trip of the engine state, and one committed settings file with a hash.
- **D10. Earlier-week RIPE Atlas files.** Named like the IODA ones, and both files of a pair are required. Revised by D33.
- **D11. An interval that excludes its own estimate.** The interval widens until it contains the estimate, and a boolean says that it did. Reason: an interval that excludes its own estimate is wrong on its face, and the reader should know when it was repaired.
- **D12. Identity properties.** Each recursion has its own identity, in its own form. Superseded in part by D24, D25 and D28.
- **D13. Attribution weights.** A weight from counts exists only for a yes-or-no observation with no baseline. Routes are one observation per event. The reference set holds no internet-only event, so the attribution carries the label `uncalibrated`. Revised by D27.
- **D14. CPU budget.** The Node benchmark passes only well under the per-update budget, to leave room for the Worker budget, and it is called a proxy.
- **D15. Unchanged, recorded by design.** The same-day minimum and the region codes.
- **D16. Registry and settings details.** The forecast and scheduled signals of Red Eléctrica stay in the family `grid`. The registry has no family for browser battery reports. The cadence floor of a heartbeat source is held per source in the settings. Its source is superseded by D19.
- **D17. Settings table has no delay.** The table of detector settings has no onset time, so its delay is "not defined".
- **D18. Same-day minimum.** `settings.sameDayMinBins`, the same number as the minimum gaps of a known rhythm. Reason: one small-sample floor in the settings, and the smallest sample for which the MAD is a mean of two central deviations.
- **D19. Cadence floors are measured.** They are measured from the committed fixtures by a script, with the names of the files, and checked by a test that measures again. Reason: no cadence is read from the prose of `docs/SOURCES.md`. This supersedes the cadence sentence of D16.
- **D20. Two readings confirmed.** Inside a block, families with devices expected share the whole weight and the others get zero, and when none has any they share it equally. In live operation the routes observation is the latest ratio, re-used and never added twice.
- **D21. No other detector.** Shiryaev–Roberts, Page–Hinkley, online changepoint detection, Viterbi and a burst automaton are not added. Reason: each would repeat the job of a piece already present, and the method forbids that. D6 is closed.
- **D22. Device evidence is on top of the baseline.** A device is silent with probability `p0 + d (1 − p0)`. The evidence is the log of the integrated probability over the binomial at `p0`, and `p0` is the Jeffreys estimate with no clamp. Reason: a floor on `p0` is a hand-set number, and a small `n` must give weak evidence by construction. This supersedes the earlier formula and the cap on the evidence of a small `n`. The scaling property of the first version is withdrawn, because it is false.
- **D23. Level evidence is in units of the baseline spread.** One pair of noise settings then serves megawatts and prefix counts alike. A zero spread gives no evidence. The drop is uniform up to `D`, the evidence never rises when the value rises, and a rise is evidence against an outage. The gate sentence is revised by D35.
- **D24. Dark share per family without accumulation.** The forgetting factor is replaced by a windowed Jeffreys posterior with the two parameters adding up to the number of devices plus one. Reason: four constraints must hold together (one look at the fleet, a prior that is never forgotten, a stable estimate for a small `n`, and a fast response to a step), and proportional rescaling breaks the third. The Beta-Binomial identity becomes non-strict.
- **D25. Onset without drift.** The CUSUM has no drift term, and each family sum is capped so that it can come back down. Reason: the evidence already falls under normal conditions, so a drift would be a second penalty. This supersedes the drift of the first design.
- **D26. P(outage) has two states.** The transition probabilities follow from outages per zone and year and the expected length of an outage. The third state and its typed weights are removed. Reason: "recovering" is a label, and a typed emission weight is a hidden guess.
- **D27. Attribution weights come from the grid itself.** For grid and grid frequency the weight is that family's own evidence of a drop. Reason: under "internet only" the grid is normal, so its own evidence is the likelihood ratio, with no table to type. The `routesIntactThreshold` was chosen after the fifteen routing ratios of the reference set were seen. It is kept, and not re-derived. This revises D13.
- **D28. Fused dark share has no memory.** Weights inside a block follow the inverse variance and add up to one, and information adds across blocks. Reason: the memory over time lives in piece 4 and nowhere else, so the fusion cannot count it twice.
- **D29. Levels without a detection threshold.** Watch is the upward crossing of the onset threshold. Confirmed needs two independent blocks above the block threshold. Reason: one threshold, derived from the target, and one more from the block error rate.
- **D30. Hindsight without the smoother.** The hindsight curve is the same computation run again with every late observation in. Reason: the smoother would be a tenth piece with its own assumptions.
- **D31. Every setting has a kind.** Derived, measured or assumption, and this document says which and lists the assumptions together. Reason: no number is a hidden guess.
- **D32. Episode lifecycle.** The "event is open" of the method becomes the episode. Confirmed by D40.
- **D33. Earlier-week RIPE Atlas fixtures are committed.** Their zones are every country with enough connected probes that day, the affected zones included, and the scoreboard keeps them apart from the event controls. Reason: honest controls need windows with no known event, and the same engine must reproduce their reference figures. This revises D8 and D10.
- **D34. The scaling property is withdrawn.** No requirement states that multiplying `n` and `k` by one factor leaves P(outage) unchanged or never lowers it. Reason: D22 showed it is false.
- **D35. Level filter gate and freeze.** While an episode is open the level filter is frozen: it neither corrects nor predicts, so its variance does not grow. With no episode open, a gated filter only predicts. Reason: an outage must never be learnt as normal, and a change that is not an outage must be learnt eventually. This revises the gate sentence of D23.
- **D36. Drop scale, not maximum drop.** The setting `D` shapes the likelihood of the outage hypothesis and does not cap the evidence. Reason: the name "maximum" said the opposite of what the formula does.
- **D37. When attribution evidence is added.** Demand evidence is added in every bin where the drop persists. The routes observation counts once per episode. Reason: a persistent drop is measured again each bin, and a yes-or-no observation is one observation.
- **D38. Baseline slot.** One hour by default, a shorter slot declared per family in the registry. Only the radio family declares one. Reason: its counts dip at the top of every hour and must be compared with the same dip.
- **D39. Rewordings accepted.** The late-data snapshot is per zone, the family dark share is a windowed Jeffreys posterior, the same-day baseline stops before the bin being judged, and `p0` is pooled per family and zone over its baseline bins.
- **D40. Episode lifecycle confirmed, with a quiet-close rule.** An episode whose P(outage) never reached one half closes after the onset statistic has stayed below its threshold for `settings.episodeQuietBins` bins. Reason: without it such an episode would stay open forever and freeze the baseline.
- **D41. Attribution is absorbing.** At the first crossing the statistic and the answer are frozen until the episode closes, and only the replay of piece 5 can change them. Reason: an answer that flips back and forth would be useless to a reader.
- **D42. Which grid signals give evidence.** Only demand series do: `Load` of energy-charts and `real` of Red Eléctrica. Generation by fuel is shown and not weighed. Where a zone has two demand series they have equal weights inside the block. Reason: a plant can stop for reasons that are not a failure of the grid.
- **D43. Frequency is two-sided and feeds attribution only.** A grid that loses load or generation moves the frequency either way. The registry says which zones each frequency series serves.
- **D44. Dilution inside a block is accepted.** Inside a block the evidence is the weighted mean, so a family that sees nothing dilutes a family that sees a lot. This is a known cost of not counting correlated witnesses twice, and it is described in the section on known weaknesses.
- **D45. Calibration and measurement never share windows.** The calibration factor uses the earlier-week windows of weeks two and three. False alarms are reported on the event windows and on week one. The scoreboard prints both lists of windows. The calibration multiplier stays.
- **D46. Design choices stated as assumptions.** The variance rule of the fusion, the dark-share window, the gate, the drop scale, the late window, the fleet-drift half-life, the quiet bins and the disagreement threshold are assumptions, and the disagreement threshold is not measured.
- **D47. A second witness in the controls.** IODA holds one multi-country response per window, so a control zone with RIPE Atlas and IODA data has two independent blocks and can reach confirmed.
- **D48. Honest scoreboard for the controls.** The scoreboard counts control zone-hours by the number of blocks with data and by grid witness, reports false alarms by level and kind, and lists every confirmed in a control zone. It has a top-level `headline` object that the lab returns as it is.
- **D49. The compare tool and engine purity.** The engine stays pure. It exports statistics from a generated data module that `npm run validate` writes from figures the reference statistics computed.
- **D50. Look at real data first.** While implementing each statistic the agent used the lab tools, and each task report names the calls.
- **D51. More grid fixtures need no code change.** Grid fixtures of other events with the Iberian names are found by name. An event with no grid witness keeps the kind `undetermined`, and the scoreboard counts the events that have one (`validation/scoreboard.json#gridWitnessEvents`).
- **D52. Scratch files.** They live only in `.cache/`, and a test checks the repository root.
- **D53. No `gateRelearnBins`.** The setting is removed. With no episode open a gated filter only predicts, its variance grows, and it corrects again once the variance has grown enough. Reason: the growth of the variance already does the job, so a second counter would be a second hidden number.
- **D54. Three lab tests change.** One more test of the lab expects "not built yet" and breaks once the export exists, so it keeps that state under test with a module mock. This revises D49 in that the lab changes only these tests.
- **D55. The IODA adapter is unchanged.** The validator selects the country by `entityCode`.
- **D56. The gate is `npm run validate`.** The lab applies one tolerance to every non-count value, while the requirements demand equality for seconds, hertz, megawatts and timestamps. The validator is therefore the gate, and the lab is a fast check that may be looser.
- **D57. Scoreboard and lab agree where values are equal.** Where the engine value equals the reference value, both give the same pass or fail.
- **D58. Tests run against the engine source, never against a build.** A stale build can then neither pass nor fail a test.
- **D59. Exact upper limit, not a rounded one.** The one-sided Poisson limit is computed exactly in `scripts/validate/poisson.ts` for zero, one and any other number of alarms. Reason: a rounded limit for zero alarms said nothing when an alarm was seen. The ablation is a list of pieces passed to the same `updateZone`, not a second detector.
- **D60. A recovered zone starts again from zero, and a level baseline must cover its window.** At the bin an episode closes every detecting family CUSUM restarts at zero and the bin counts as below the threshold for the next opening; a level needs an open episode. A same-day baseline of a level witness counts only once its points cover `settings.sameDayMinCoverage` of the window. Reason: held CUSUMs reopened alerts that no witness supported, and four consecutive points of a smooth series measure the noise of the instrument.

## Validation and where the figures are

`npm run validate` regenerates `validation/scoreboard.json` and `validation/SCOREBOARD.md` from `fixtures/` and `reference/` alone, and exits non-zero when it cannot. The acceptance gate compares the reference statistics with `reference/expected.json` and `reference/iberia-witnesses.json`: counts exactly and ratios within the stated tolerance. Its result is in `validation/scoreboard.json#referenceGate` and `validation/scoreboard.json#result`. The figures `iberia2025OtherWitnesses` are hand measurements with different bins, and the scoreboard says so in `validation/scoreboard.json#referenceGate.otherWitnessesNote`.

The detector figures are in these places:

- Events detected at watch and at confirmed, the median delays and the false alarms: `validation/scoreboard.json#headline`. Each is a fact with its value, unit, source and certainty.
- Per event and zone: whether it was detected, the highest level, the delays from the verified onset, the kind and the minute it was given, and the blocks behind confirmed: `validation/scoreboard.json#detector.detector.events`.
- False alarms by level and by kind, the control zone-hours by number of blocks, and the windows of calibration and of measurement: `validation/scoreboard.json#detector.detector.accounting` and `validation/scoreboard.json#detector.windows`.
- Every confirmed in a control zone, with its zone, window, level, kind and blocks: `validation/scoreboard.json#detector.detector.accounting.confirmedList`. Nobody looked up what happened in those weeks, so an entry may be a real disruption. Each entry is a candidate to check by hand and the false-alarm figures are an upper reading.
- The ablation, with each piece removed in turn: `validation/scoreboard.json#detector.ablation`. A piece that does not change a figure is reported as such.
- The run without IODA and RIPEstat: `validation/scoreboard.json#detector.withoutIodaRipestat`. The engine must answer without them, and they add evidence without being required.
- The eight rows of the settings table: `validation/scoreboard.json#detector.settingsTable.rows`.
- When no false alarm is seen in `N` zone-hours the scoreboard prints an exact one-sided upper limit and never zero (D59).

## Known weaknesses

### The detector and its false-alarm target

The target is stated before measuring, in `settings.falseAlarmTarget`. The scoreboard compares the confirmed false-alarm rate in the measurement windows with it and writes the verdict in `validation/scoreboard.json#headline.falseAlarmTarget.verdict`, with the full sentence in `validation/scoreboard.json#headline.falseAlarmTarget.statement`. The committed scoreboard says that the detector does not meet the target. No setting was changed after the measurement windows were run, and none will be changed to make this verdict pass, because that would turn the measurement windows into calibration windows.

### The calibration factor does not rest on saturation

The raw threshold is the one derived from the target. Each family sum is capped, and the statistic of a zone with two blocks can reach at most two caps. The factor was fixed by the earlier-week windows of weeks two and three (`validation/scoreboard.json#calibration`). The field `validation/scoreboard.json#calibration.saturated` says whether the highest level that crossed more often than the budget is the highest level the statistic can reach, and `validation/scoreboard.json#calibration.maxReachable` holds that level. When it is saturated, the factor is a ceiling and not a fitted quantile: the empirical threshold sits at the top of what the statistic can reach, so the factor cannot be refined with these windows. In the committed run it is not saturated: the level that fixed the factor is below the highest level the statistic can reach, and no window reached that highest level (`validation/scoreboard.json#calibration.level`, `maxReachable` and `maxObservedStatistic`). The factor is therefore fitted on a level inside the range, by the few crossings in `crossingsThatFixedIt`, and rests on very few of them. The earlier factor was a ceiling: a level witness judged against a same-day baseline of a few points made several calibration windows reach the top (decision D60). The number of windows that reached it is in `validation/scoreboard.json#calibration.crossingsThatFixedIt`, and the crossings at the committed threshold are in `validation/scoreboard.json#calibration.crossingsAtCommittedThreshold`. The budget of crossings is in `validation/scoreboard.json#calibration.allowedCrossings`, from the false-alarm target and the zone-hours of calibration.

### One baseline kind everywhere

The committed fixtures hold one day of each window, so calibration and measurement both used the same-day baseline and none used the hour-of-week baseline. The scoreboard says this in `validation/scoreboard.json#calibration.baselineSentence` and splits its figures by baseline kind in `validation/scoreboard.json#detector.byBaselineKind` and `validation/scoreboard.json#calibration.baselineKinds`. The same-day window cannot see the weekly cycle, so its false-alarm figures are an upper reading for a deployment with weeks of history, and nothing here says how the hour-of-week baseline would behave.

### The attribution is uncalibrated

The reference set holds no event in which only the internet failed. Every ratio of the attribution therefore has one half on its internet-only side, and the test tolerance in `settings.sprtAlpha` and `settings.sprtBeta` is an assumption that no measurement can check. Each event carries the label `uncalibrated` in `validation/scoreboard.json#detector.detector.events`, field `attributionCalibration`. The answer `undetermined` is the honest result while the test sits between its thresholds. An event seen only by internet witnesses stays `undetermined`, because the routes are one observation per episode and cannot cross a threshold alone. Thresholds are not chosen to force a result.

### The routes threshold was chosen after seeing the data

The `settings.routesIntactThreshold` of 0.90 was chosen after the fifteen routing ratios of the reference set were seen. The ratios range from slightly below it to close to one. It is kept for that reason and is not re-derived, because deriving it again from the same fifteen ratios would only make the choice look measured. It has not been tested on any other set, and routes are used only for attribution, never for detection.

### Dilution inside a block (D44)

Inside a block the evidence and the CUSUM are weighted means. A family that sees nothing therefore pulls down a family of the same block that sees a lot, so one family of a block with several families may fail to cross the threshold alone. This is the price of not counting correlated witnesses twice. It affects only blocks with more than one family, which today is the `ioda` block. Treating a block as the maximum of its families for watch would recover the lost sensitivity at the cost of a second aggregation rule, and was not implemented.

### Red Eléctrica

Every figure computed from a Red Eléctrica observation carries the value the source published, with no unit conversion and no rescaling. Its source id is the Red Eléctrica source id and is never relabelled under another source. Its observation time is the start of the bin, and its retrieval time is the date of last update of the source, so that the validator and the interface can show the source name and that date beside the figure. Only the `real` series gives evidence (D42). The forecast and scheduled series stay in the grid family and give none. A value the source did not publish is missing and never zero.

### Other artefacts, each with a test

- Some countries show chronic mass probe disconnections unrelated to power. Per-zone baselines exist for this reason.
- A probe that disconnects several times in one window counts once.
- Amateur-radio receiver counts dip at the top of every hour, so they are compared with the same slot.
- Citizen air sensors go silent often for reasons of their own, so their normal silence rate `p0` is one figure per family and zone from the baseline counts.
- Where most reachable hosts have backup power, even a national failure of the grid produces a small drop. The engine reports a dark share and never customers.
- A browser that cannot read its battery reports "charging". Only a change from charging to battery counts, and the absence of reports weighs zero.

## What the engine cannot tell

- It cannot tell a blackout in which the reachable hosts run on backup power, because the witnesses that need the internet keep speaking. The drop it sees is small, and the dark share it reports is the share of witnesses, not of people.
- It cannot tell an internet-only disruption when the zone has no grid witness, because the attribution then has nothing that separates the two causes. The kind stays `undetermined`.
- It cannot detect an outage in a zone with no witness. "No witnesses here" is an answer.
- It cannot give a customer count. A magnitude is labelled uncalibrated unless an official figure for that zone and episode is supplied, and no customer count is ever computed.
- It cannot predict the date of a blackout, and it forbids itself to try.
- It cannot say when power will return. It says whether recovery has started and what share has come back.
- It cannot name the cause when the kind is `undetermined`. It then says disruption, with the cause undetermined.
