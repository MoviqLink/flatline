# Reference results

These files are the acceptance targets for the detection engine.

- `events.json`: 13 known blackouts (2022–2025, four continents) and the countries affected.
- `expected.json`: what an independent analysis measured for those events from open archives, plus control statistics from unaffected countries and from normal weeks.

The analysis was done before the build, with exploratory Python scripts that are not part of the app. The app is a second, independent implementation: it must reproduce the counted values exactly and the ratios within 0.02, from the same archives.

Two cautions:

- Event dates and onset times were recalled from public reporting. Each needs a citable source before publication.
- The files are read-only. If the engine disagrees with them, find out why; do not edit the target.
