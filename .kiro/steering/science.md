---
inclusion: auto
name: science
description: The statistical model and the validation rules: baselines, evidence, filters, fusion, attribution, levels and known artefacts. Use when writing or changing the detection engine, the validation script, the scoreboard or any figure that is a statistical claim.
---

# Scientific method

Flatline makes statistical claims. These conventions are binding.

## Definitions

- **Witness**: a population of devices, or a signal, tied to a zone. Example: RIPE Atlas probes in Spain.
- **Observation**: for one witness, zone and time bin, either `n` devices expected and `k` gone quiet, or a ratio to baseline for aggregate signals.
- **Heartbeat witness**: devices that only report while they are alive (air sensors, radio receivers, sentinels). There is no "down" event. A device is silent once it has missed its own usual reporting interval by a set margin, and that is what `k` counts.
- **Baseline**: the witness's own normal behaviour in that zone, by hour of week, as a robust median and spread. Never a global constant.

## Model

Nine recursive pieces. Each has one job, constant cost and constant memory per update. A piece that repeats the job of another is not added. Every fixed number is either derived from a stated target or measured from committed data, and lives in one settings file.

1. **Baseline.** Devices expected alive per family, zone and hour of week: the median and a robust spread of the last 8 weeks of that hour. History is never invented: with fewer than two earlier weeks the baseline is the same-day window of the reference method, and the output says which baseline was used and from how many weeks. The slot of the week is one hour, unless the registry declares a shorter one for a family whose normal behaviour changes inside the hour.
2. **Fleet drift.** An exponentially weighted moving average follows the slow change in the size of each family between weeks. It is frozen while an episode is open, so that an outage is never learnt as normal. An episode is the period during which the engine holds an outage open for a zone; it is not an event of the reference set.
3. **Evidence.** Per family and time bin, a log-likelihood ratio of "outage" against "normal". It never falls when silence rises.
   - Normal: each of `n` devices is silent with the baseline rate `p0`. `p0` is the Jeffreys estimate from the baseline counts, `(silent + 0.5) / (devices + 1)`, and is never a hand-set floor.
   - Outage: the size is unknown, so a dark share `d`, uniform between 0 and 1, comes on top of the baseline. A device is then silent with probability `p0 + d × (1 − p0)`. The probability of `k` silent is `(1 − I(p0; k + 1, n − k + 1)) / ((n + 1) × (1 − p0))`, where `I` is the regularised incomplete beta function. With `p0 = 0` this is exactly `1 / (n + 1)`. A small `n` gives weak evidence by construction, and fewer silent devices than usual is evidence against an outage.
   - A level witness (a number per time bin) is measured as its deviation from the hour-of-week baseline, in units of the baseline spread, and tracked with a local-level Kalman filter. Outage: a drop of unknown size, uniform between 0 and a stated scale `D`, in those units. `D` shapes the outage hypothesis and does not cap the evidence. The evidence for a standardised innovation `z` is `z² / 2 + ln(√(2π) / D) + ln(Φ(z + D) − Φ(z))`. A rise is evidence against an outage.
   - Of a grid family only the demand series give evidence, here as in attribution; generation by fuel is shown and not weighed, because a plant can stop for reasons that are not an outage.
   - An innovation beyond a stated gate does not correct the filter, so that an outage is never learnt as normal. While an episode is open in the zone the filter is frozen: it neither corrects nor grows less sure. With no episode open, a level that stays beyond the gate is learnt again after a while, which is right for a change that is not an outage.
   - A value the source did not publish is missing, never zero. Missing values add no evidence.
4. **Dark share per family.** A Beta estimate from a Jeffreys prior over a short stated window of bins, with a mean and a variance that stay within 0 and 1 and are honest with three devices: 0 silent of 3 is 0.125 with a standard deviation of 0.148, not "0 for certain", and it is still that after a hundred bins of 0 of 3. Consecutive bins look at the same devices, so the estimate never claims more than one look at the fleet: its two parameters add up to at most `n + 1`. The prior is not forgotten. The memory over time lives here and nowhere else, and it is cut when an event opens or closes.
5. **Late data.** One mechanism for every piece: keep the last `L` bins per family and a copy of the state at the start of that window. An observation that arrives late corrects its own bin and the recursions are replayed from the copy. Figures inside the window are provisional and say so.
6. **Onset.** One cumulative sum (CUSUM) of the evidence per family, run on the time of the data and not on the time of arrival, so that families with different delays do not disturb each other. It has no drift term of its own: the evidence of piece 3 already falls under normal conditions. Inside a correlation block the family sums are combined as a weighted mean, and the zone statistic is the sum over blocks. A family that stands alone in its block is therefore enough to cross; inside a block of several families, one of them alone may not be, because its block-mates measure the same thing and see nothing. The threshold comes from a false-alarm target and is not tuned by eye: `ln(bins per day × zones ÷ false alarms allowed per day)`, raised by a factor calibrated on the control zones. The onset is the earliest time at which a contributing family last stood at zero.
7. **P(outage).** A two-state hidden Markov model (normal, outage), run forward over the evidence. The likelihood ratio of its two states is exactly the exponential of the zone evidence. Its two transition probabilities are not typed: they follow from two stated quantities, outages per zone and year, and the expected length of an outage. Evidence adds across independent correlation blocks. Inside a block it is a weighted mean, with weights proportional to the devices expected and adding up to one, so that witnesses which share infrastructure are not counted twice. Blocks are declared in the witness registry. A block groups families whose measurement errors are correlated, because they share measurement infrastructure or the same underlying data. Two families that go quiet for the same real cause are not one block for that reason: that is what witnesses are for. P(outage) is a point probability and carries no interval; intervals belong to the dark share and the magnitude.
8. **Attribution.** A sequential probability ratio test between "power" and "internet only", started at the onset and fed only by the witnesses that can tell them apart: grid demand and generation, grid frequency, battery reports and routing tables. The silence of a witness that needs the internet to speak weighs zero here. Under "internet only" the grid is normal, so for grid and frequency the weight is that family's own evidence of a drop against its baseline. For a yes-or-no observation with no baseline, such as routes staying intact, the weight comes from counts in the reference set, with a Jeffreys prior, and is one half where no reference case exists. As in piece 3, of a grid family only the demand series give evidence. A drop that persists is measured again in every bin, so its evidence adds bin by bin, while the routes are one observation per episode. Frequency moves either way when a grid loses load or generation, so its alternative is two-sided, and one frequency series serves every zone of its synchronous area. Three answers: electrical, internet disruption, and "undetermined" while the test sits between its two thresholds. The answer is fixed at the first threshold crossed; only late data inside the late window can correct it.
9. **Fused dark share.** The family estimates of one bin, combined in information form. It keeps no memory of its own: the memory is in piece 4. Each family is a measurement with the mean and variance of piece 4, never the raw `k / n`. Across independent blocks information adds. Inside a block it is averaged with weights that add up to one, larger for the family with the smaller variance, so the interval is never narrower than the best family of that block.

An open episode is labelled "recovering" once its fused dark share has fallen below half of its peak. After an episode has closed, the hindsight curve is the same computation run again once every late observation is in. Hindsight figures are labelled as such and never replace what was published in real time.

**Magnitude.** log10 of person-hours affected, with an interval. It is marked "calibrated" only where official ground truth exists.

**Levels.** "Watch": the zone statistic of piece 6 crosses its threshold; one block is enough. "Confirmed": in addition, two or more independent blocks each stand above the block threshold, `ln(1 ÷ block error rate)`. An episode opens at the first watch. It closes when P(outage) falls below one half after having reached it, or, if it never reached one half, when the zone statistic has stayed below its threshold for a stated number of bins. Only "confirmed" raises an alert, and the alert names the kind given by piece 8. The words "power outage" and "blackout" are used only when the kind is electrical. Otherwise the output says disruption, with "internet" or "cause undetermined".

## Validation

- Thresholds are fixed in the spec before measuring. Changing one means re-running validation and committing the new scoreboard.
- The scoreboard reports, per detector setting: events detected out of events, false alarms per zone-hours of control, and detection delay. It states how many zone-hours of control there were. When no false alarm is seen in `N` zone-hours it prints the 95 % upper bound `3 / N`, never zero.
- The scoreboard carries an ablation table: the same figures with each piece of the model removed in turn. A piece that does not change a figure is reported as such.
- Controls are unaffected countries in the same windows, and every zone one, two and three weeks earlier.
- The factor that calibrates the onset threshold and the false-alarm figures never use the same windows. Calibration uses the earlier weeks two and three; false alarms are reported on the event windows and on the earlier week one.
- A zone with data from one block only cannot reach "confirmed". The scoreboard counts the zone-hours of control by the number of blocks with data, and reports false alarms by level and by kind. A false blackout alarm is a "confirmed" of kind electrical in a control zone.
- Every alert in a control zone is listed with its zone, window, level and kind, so that it can be checked by hand: nobody looked up what happened in those weeks, and it may be a real disruption.
- Acceptance targets are in `reference/expected.json` and `reference/iberia-witnesses.json`. The engine must reproduce counted values exactly and ratios within 0.02.
- Every recursion is tested against a hand-computed example.
- The level Kalman filter, which serves demand and frequency alike, is also tested against the property that with one measurement and no noise it returns that measurement. The fusion of piece 9 is tested against the property that with one family it returns that family's own dark share.
- The other recursions have their own identity. With one family the zone CUSUM equals that family's CUSUM. When the same observation repeats, the Beta-Binomial mean moves from the prior towards `k / n` and never passes it. With no evidence the hidden Markov model settles at the stationary distribution of its transition matrix.
- Every weight in attribution comes from counts in `reference/` or `fixtures/`, or is one half when no reference case exists. An observation that is not independent from bin to bin counts once per episode.

## Known artefacts (each needs a test)

- Some countries show chronic mass probe disconnections unrelated to power (seen for CN and IR). Per-zone baselines exist for this reason.
- Amateur-radio receiver counts dip at the top of every hour. Compare like with like.
- Where most reachable hosts have backup power, even a national blackout produces a small drop (13–18 % in the reference cases). Report dark share, not customers.
- A probe that disconnects several times in one window counts once.
- Citizen air sensors go silent often for reasons of their own (Wi-Fi, a pulled plug). Their normal silence rate is high. Each sensor is judged silent or not against its own reporting rhythm, and the normal silence rate is one figure per family and zone, from the baseline counts.
- Routing tables can stay intact through a national blackout. Routes tell the kind of failure; they do not detect it.
- A browser that cannot read its battery reports "charging". Only a change from charging to battery counts, and the absence of reports weighs zero.

## Forbidden

- Customer counts without calibration.
- Predicting the date of a blackout.
- Any statistic that `npm run validate` does not regenerate.

## The reference procedure

The exact steps behind the acceptance targets:

#[[file:reference/METHOD.md]]
