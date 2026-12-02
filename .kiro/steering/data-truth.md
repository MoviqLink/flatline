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

1. The UI renders the certainty label and the source next to every figure. No bare numbers.
2. No figure is typed by hand into copy, README or UI. Text pulls from generated JSON.
3. Stale data is shown as stale. Every source has a maximum age. Beyond it the witness is "stale" and contributes no evidence.
4. A source that cannot be reached is not evidence of an outage. Keep "source unreachable" apart from "devices went quiet".
5. When sources disagree, show the disagreement. Do not average it away.
6. Each source's name, licence and link appears on the Sources page.
