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

Nine recursive pieces. Each has one job, constant cost and constant memory per update. A piece that repeats the job of another is not added.

1. **Baseline.** Devices expected alive per family, zone and hour of week: the median and a robust spread of the last 8 weeks of that hour. History is never invented: with fewer than two earlier weeks the baseline is the same-day window of the reference method, and the output says which baseline was used and from how many weeks.
2. **Fleet drift.** An exponentially weighted moving average follows the slow change in the size of each family between weeks. It is frozen while an event is open, so that an outage is never learnt as normal.
3. **Evidence.** Per family and time bin, a binomial log-likelihood ratio of `k` silent out of `n`.
   - The size of an outage is unknown, so the outage hypothesis takes the dark share as uniform between 0 and 1. The probability of any `k` is then exactly `1 / (n + 1)`, and the evidence is `ln(1 / (n + 1))` minus the log of the binomial probability at the baseline rate. A small `n` gives weak evidence by construction.
   - A level witness (a number per time bin) is tracked with a local-level Kalman filter around its hour-of-week baseline. The evidence is the log-likelihood ratio of the standardised innovation under "normal" against a drop.
   - A value the source did not publish is missing, never zero. Missing values add no evidence.
4. **Dark share per family.** A Beta-Binomial update with a forgetting factor, from a Jeffreys prior. It gives a mean and a variance that stay within 0 and 1 and are honest with three devices: 0 silent of 3 is 0.125 with a standard deviation of 0.148, not "0 for certain".
5. **Late data.** One mechanism for every piece: keep the last `L` bins per family and a copy of the state at the start of that window. An observation that arrives late corrects its own bin and the recursions are replayed from the copy. Figures inside the window are provisional and say so.
6. **Onset.** One cumulative sum (CUSUM) per family, run on the time of the data and not on the time of arrival, so that families with different delays do not disturb each other. The zone statistic is the sum over families. The threshold comes from a false-alarm target and is not tuned by eye: `ln(bins per day × zones ÷ false alarms allowed per day)`, raised for correlated families by calibration on the control zones. The onset is the earliest time at which a contributing family last stood at zero.
7. **P(outage).** A three-state hidden Markov model (normal, outage, recovering), run forward over the evidence. Evidence adds across independent correlation blocks. Inside a block it is a weighted mean, with weights proportional to the devices expected and adding up to one, so that witnesses which share infrastructure are not counted twice. Blocks are declared in the witness registry. A block groups families whose measurement errors are correlated, because they share measurement infrastructure or the same underlying data. Two families that go quiet for the same real cause are not one block for that reason: that is what witnesses are for. P(outage) is a point probability and carries no interval; intervals belong to the dark share and the magnitude.
8. **Attribution.** A sequential probability ratio test between "power" and "internet only", fed only by the witnesses that can tell them apart: grid demand and generation, grid frequency, battery reports and routing tables. The silence of a witness that needs the internet to speak weighs zero here. Three answers: electrical, internet disruption, and "undetermined" while the test sits between its two thresholds.
9. **Fused dark share.** A one-number Kalman filter in information form. Each family is a measurement with the mean and variance of piece 4, never the raw `k / n`. Across independent blocks information adds. Inside a block it is averaged with weights that add up to one (covariance intersection), so the interval never narrows on repeated evidence. Its process noise rises when piece 7 sees a transition.

After an event has closed, a Rauch–Tung–Striebel pass over the stored bins may produce the hindsight curve. Hindsight figures are labelled as such and never replace what was published in real time.

**Magnitude.** log10 of person-hours affected, with an interval. It is marked "calibrated" only where official ground truth exists.

**Levels.** "Watch" needs one witness family that detects. "Confirmed" needs two or more independent blocks of families that detect. Only "confirmed" raises an alert, and the alert names the kind given by piece 8. The words "power outage" and "blackout" are used only when the kind is electrical. Otherwise the output says disruption, with "internet" or "cause undetermined".

## Validation

- Thresholds are fixed in the spec before measuring. Changing one means re-running validation and committing the new scoreboard.
- The scoreboard reports, per detector setting: events detected out of events, false alarms per zone-hours of control, and detection delay. It states how many zone-hours of control there were. When no false alarm is seen in `N` zone-hours it prints the 95 % upper bound `3 / N`, never zero.
- The scoreboard carries an ablation table: the same figures with each piece of the model removed in turn. A piece that does not change a figure is reported as such.
- Controls are unaffected countries in the same windows, and the same zones one, two and three weeks earlier.
- Acceptance targets are in `reference/expected.json` and `reference/iberia-witnesses.json`. The engine must reproduce counted values exactly and ratios within 0.02.
- Every recursion is tested against a hand-computed example.
- The two Kalman filters are also tested against the property that with one family and no noise they return that family's own measurement.
- The other recursions have their own identity. With one family the zone CUSUM equals that family's CUSUM. When the same observation repeats, the Beta-Binomial mean moves from the prior towards `k / n` and never passes it. With no evidence the hidden Markov model settles at the stationary distribution of its transition matrix.
- Every weight in attribution comes from counts in `reference/` or `fixtures/`, or is one half when no reference case exists. An observation that is not independent from bin to bin counts once per event.

## Known artefacts (each needs a test)

- Some countries show chronic mass probe disconnections unrelated to power (seen for CN and IR). Per-zone baselines exist for this reason.
- Amateur-radio receiver counts dip at the top of every hour. Compare like with like.
- Where most reachable hosts have backup power, even a national blackout produces a small drop (13–18 % in the reference cases). Report dark share, not customers.
- A probe that disconnects several times in one window counts once.
- Citizen air sensors go silent often for reasons of their own (Wi-Fi, a pulled plug). Their normal silence rate is high and is measured per device.
- Routing tables can stay intact through a national blackout. Routes tell the kind of failure; they do not detect it.
- A browser that cannot read its battery reports "charging". Only a change from charging to battery counts, and the absence of reports weighs zero.

## Forbidden

- Customer counts without calibration.
- Predicting the date of a blackout.
- Any statistic that `npm run validate` does not regenerate.

## The reference procedure

The exact steps behind the acceptance targets:

#[[file:reference/METHOD.md]]
