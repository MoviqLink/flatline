---
inclusion: always
---

# Data truth

Every figure shown to a user or written into a generated file is a `Fact`:

```ts
{ value, unit, sourceId, observedAt, retrievedAt, certainty }
```

`certainty` is one of:

- `official`: published by a grid operator or utility.
- `measured`: counted directly from a witness, for example "142 of 196 probes disconnected".
- `inferred`: produced by the engine from witnesses (probability, dark share, magnitude).
- `reference`: taken from the independent reference analysis in `reference/`.

## Rules

1. Show source, observation time and certainty with the figure. Figures that share all three may use one visible footer within their card or chart. Keep a separate attribution for differing origins or certainty. Identify calculated shares and sums.
2. No figure is typed by hand into copy, README or UI. Text pulls from generated JSON.
3. Stale data is shown as stale. Every source has a maximum age. Beyond it the witness is "stale" and contributes no evidence.
4. A source that cannot be reached is not evidence of an outage. Keep "source unreachable" apart from "devices went quiet".
5. When sources disagree, show the disagreement. Do not average it away.
6. Each source's name, licence and link appears on the Sources page.

## Third-party data

`docs/SOURCES.md` has the terms of every source. These rules follow from them:

1. Every witness carries its credit line, exactly as written in `docs/SOURCES.md`, wherever its data is shown: map, replay, `/lite`, API responses.
2. Payloads from IODA and RIPEstat are never committed, cached in a public store or re-served by our API. The app reads them from the owner's API and publishes only figures computed by the engine.
3. Red Eléctrica figures always show the source name and the date of last update, and are never rescaled or relabelled.
4. No source logo anywhere.
5. A new source needs its terms read and a row in that table before any code is written for it.
6. The engine must give an answer without IODA and without RIPEstat. They add evidence; they are never required.
