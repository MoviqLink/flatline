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

1. **Per witness.** Binomial count `k` of `n` against the baseline rate. Evidence is the log-likelihood ratio against an outage alternative. A small `n` gives weak evidence by construction.
   - A level witness (a number per time bin) is tracked with a local-level Kalman filter around its hour-of-week baseline. The evidence is the log-likelihood ratio of the standardised innovation under "normal" against a drop.
   - A value the source did not publish is missing, never zero. Missing values add no evidence.
2. **Onset.** A cumulative sum of that evidence over time. The alarm threshold comes from a target false-alarm rate and is not tuned by eye.
3. **Fusion.** Evidence adds across independent witnesses. Witnesses that share infrastructure are discounted; correlation groups are declared in the witness registry.
4. **State.** Two filters, each doing one job:
   - A three-state hidden Markov model (normal, outage, recovering), run forward over the fused evidence, yields P(outage).
   - A Kalman filter fuses the dark share measured by every witness family into one estimate with a credible interval. Each family is a measurement whose variance is its binomial variance, so a family with few devices weighs little. Families in the same correlation group share one measurement.
5. **Attribution.** Edge dark and routing table intact, with grid data when available, means electrical. Routes withdrawn means internet disruption. Anything else is "undetermined".
6. **Magnitude.** log10 of person-hours affected, with an interval. It is marked "calibrated" only where official ground truth exists.
7. **Levels.** "Watch" needs one witness family. "Confirmed" needs two or more independent families. Only "confirmed" raises an alert.

## Validation

- Thresholds are fixed in the spec before measuring. Changing one means re-running validation and committing the new scoreboard.
- The scoreboard reports, per detector setting: events detected out of events, false alarms per zone-hours of control, and detection delay.
- Controls are unaffected countries in the same windows, and the same zones one, two and three weeks earlier.
- Acceptance targets are in `reference/expected.json` and `reference/iberia-witnesses.json`. The engine must reproduce counted values exactly and ratios within 0.02.
- Every filter is tested against a hand-computed example, and against the property that with one family and no noise it returns that family's own measurement.

## Known artefacts (each needs a test)

- Some countries show chronic mass probe disconnections unrelated to power (seen for CN and IR). Per-zone baselines exist for this reason.
- Amateur-radio receiver counts dip at the top of every hour. Compare like with like.
- Where most reachable hosts have backup power, even a national blackout produces a small drop (13–18 % in the reference cases). Report dark share, not customers.
- A probe that disconnects several times in one window counts once.

## Forbidden

- Customer counts without calibration.
- Predicting the date of a blackout.
- Any statistic that `npm run validate` does not regenerate.

## The reference procedure

The exact steps behind the acceptance targets:

#[[file:reference/METHOD.md]]
