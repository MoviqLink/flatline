# Reference results

These files are the acceptance targets for the detection engine.

- `events.json`: 13 known blackouts (2022–2025, four continents) and the countries affected.
- `expected.json`: what an independent analysis measured for those events from open archives, plus control statistics from unaffected countries and from normal weeks. `routingMinOverNormal` is the routed-prefix ratio from RIPEstat, the "routes intact" half of the attribution signature.

The analysis was done before the build, with exploratory Python scripts that are not part of the app. The app is a second, independent implementation: it must reproduce the counted values exactly and the ratios within 0.02, from the same archives.

- `METHOD.md`: the exact procedure behind `expected.json`, step by step.
- `onsets-verified.json`: the onset time of each event checked against a citable source, with the literal quote. Eleven match the time used in the analysis, Cuba differs by seven minutes (15:07 UTC, not 15:00) and no source read gives the minute for Czechia.

Cautions:

- `expected.json` was computed with the onset times in `events.json`. Show `verifiedOnsetUtc` to users; keep `assumedOnsetUtc` for reproducing the targets.
- Two events have an official source that was read directly (Iberia, Balkans). The rest rely on press reports, most of them quoting an official body.
- The files are read-only. If the engine disagrees with them, find out why; do not edit the target.
