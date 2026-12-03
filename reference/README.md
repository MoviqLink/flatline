# Reference results

These files are the acceptance targets for the detection engine.

- `events.json`: 13 known blackouts (2022–2025, four continents) and the countries affected.
- `expected.json`: what an independent analysis measured for those events from open archives, plus control statistics from unaffected countries and from normal weeks. `routingMinOverNormal` is the routed-prefix ratio from RIPEstat, the "routes intact" half of the attribution signature.

The analysis was done before the build, with exploratory Python scripts that are not part of the app. The app is a second, independent implementation: it must reproduce the counted values exactly and the ratios within 0.02, from the same archives.

- `iberia-witnesses.json`: what the same analysis measured for the Iberian blackout from four witnesses that have nothing to do with the internet: citizen air sensors, amateur radio receivers, generation data and the grid operator's own demand curve. Islands that kept their power are the control.
- `earlier-weeks.json`: the probe statistic over the same hours one, two and three weeks before each event, for every country with at least 10 connected probes: 3,123 windows, 24,984 zone-hours. Nobody looked up what happened in those weeks, so a high peak there may be a real outage; the 25 highest are listed so that they can be checked by hand.
- `METHOD.md`: the exact procedure behind both files, step by step.
- `onsets-verified.json`: the onset time of each event checked against a citable source, with the literal quote. Eleven match the time used in the analysis, Cuba differs by seven minutes (15:07 UTC, not 15:00) and no source read gives the minute for Czechia.
- `zone-time-zones.json`: one IANA time zone per country that appears in these files, so that a time can be shown in UTC with the local time of that zone beside it. Portugal and Spain differ by an hour, which is why there is one per zone and not one per event.

Cautions:

- `expected.json` was computed with the onset times in `events.json`. Show `verifiedOnsetUtc` to users; keep `assumedOnsetUtc` for reproducing the targets.
- Two events have an official source that was read directly (Iberia, Balkans). The rest rely on press reports, most of them quoting an official body.
- The files are read-only. If the engine disagrees with them, find out why; do not edit the target.
- 3 December 2026: `iberia-witnesses.json` was prepared again, with the same script and the same definition, after the Red Eléctrica recording was completed. It used to start at 08:00 UTC and covered less than half of the "before" window `[onset − 5 h, onset − 30 min)`; it now starts at 22:00 UTC of the day before and covers all of it. The 61 earlier rows are unchanged. Two targets changed: `redElectrica.realDemand.medianBefore` 27576 → 28173.5 and `minOverNormal` 0.064 → 0.063.
