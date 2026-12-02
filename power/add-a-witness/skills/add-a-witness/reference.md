# Reference: witness shapes and adapter error codes

This file is read from `SKILL.md`. It is taken from the adapter code in `packages/adapters/src` (`types.ts`, `result.ts` and the seven adapters). If the code and this file disagree, the code is right: fix this file.

An adapter is a pure function. It takes a raw payload (parsed JSON or its text) and returns an `AdapterResult`:

```ts
type AdapterResult<W> =
  | { ok: true; witness: W; skipReport: SkipReport }
  | { ok: false; error: { code: AdapterErrorCode; message: string } };
```

An adapter never throws, never reads the clock and never touches the network or the file system. Time is always UTC epoch seconds. A zone is an ISO 3166-1 alpha-2 country code in upper case, or a region zone (country code, a hyphen, then one to three upper-case letters or digits).

The adapter produces a witness, not a finished `Observation`. The witness is the common input shape. The engine turns it into observations per zone and time bin (`n` expected and `k` silent, or a deviation from baseline). Pick the kind that matches how the source behaves.

## Device witness (`kind: "device"`)

Use it when the source reports connect and disconnect events for a known population of devices. Example: RIPE Atlas probes.

Input form: two payloads. The device archive (one record per device with a country, a network and a status) and the event log (one record per connection change).

Output:

```ts
interface DeviceWitness {
  kind: "device";
  populations: readonly Population[]; // { zone, count, devices: DeviceRecord[] }
  events: readonly DeviceEvent[]; // { t, deviceId, zone, network, kind: "up" | "down" }
}
```

- `DeviceRecord` is `{ deviceId, zone, network, lat, lon, isAnchor }`. `network` is an autonomous system number or `null`. `lat` and `lon` are `number | null`.
- `count` of a population is the number of devices connected, not the number of records.
- The archive parser fills `populations` and leaves `events` empty. The event parser fills `events` and leaves `populations` empty. The event parser takes the already parsed archive to find the zone of each device.
- Events are sorted by time, then device id, then kind, then network, so that the result does not depend on the input order.
- A device that changes state several times in one window is still one device. Counting it once is done when binning, not in the adapter.

Reference adapter: `ripe-atlas/adapter.ts` (`parseProbeArchive`, `parseConnections`).

## Level witness (`kind: "level"`)

Use it when the source publishes a number per time step for a zone, such as a count of routes, a signal strength or a megawatt value.

Input form: one payload per zone, plus the zone passed as an argument. Some adapters also take an `AdapterContext` with the HTTP status.

Output:

```ts
interface LevelWitness {
  kind: "level";
  series: readonly (LevelSeries | IrregularSeries)[];
}
interface LevelSeries {
  kind: "regular"; // fixed step
  zone: Zone;
  signal: string;
  from: number;
  step: number;
  values: readonly (number | null)[];
}
interface IrregularSeries {
  kind: "irregular"; // one point per timestamp
  zone: Zone;
  signal: string;
  points: readonly { t: number; value: number | null }[];
}
```

- A value the source did not publish is `null`. It is never turned into zero. Missing values add no evidence.
- `signal` must have an entry in the witness registry. The registry gives its family.
- The Red Eléctrica adapter returns a `REEWitness`: a level witness that also carries `certainty: "official"` and the source's own `lastUpdate` string, unaltered.

Reference adapters: `ioda/adapter.ts` (regular series), `ripestat/adapter.ts` and `ree/adapter.ts` (irregular series), `energy-charts/adapter.ts` (`parsePublicPower`, `parseFrequency`).

## Heartbeat witness (`kind: "heartbeat"`)

Use it when devices report only while they are alive. There is no "down" event. Silence is the signal, and the engine decides when a device counts as silent.

Input form: a list of devices and a list of reports, either as two payloads (archive) or as one live payload.

Output:

```ts
interface HeartbeatWitness {
  kind: "heartbeat";
  devices: readonly DeviceRecord[]; // sorted by deviceId, code-unit order
  reports: readonly { t: number; deviceId: string }[]; // sorted by time, then deviceId
}
```

- One device is one physical unit. Sensor.Community groups several sensors of one location into one device. WSPR uses the receiver call sign as its id.
- A report copies no measured value and no sensor type. Only the time and the device id are kept.
- A device that appears in two zones is kept in the first and the other records are skipped as `zone_conflict`.
- Live parsers use countries only as zones.

Reference adapters: `sensor-community/adapter.ts` (`parseSensorArchive`, `parseSensorLive`) and `wspr/adapter.ts` (`parseWsprArchive`, `parseWsprLive`).

## Skip report

Every successful result carries a `skipReport`:

```ts
interface SkipReport {
  read: number;
  kept: number;
  skipped: number;
  byReason: Record<string, number>;
}
```

Every item read is either kept or skipped under a named reason, so `read = kept + skipped`. Use `createSkipCounter()` from `result.ts`: call `keep()` for an item kept and `skip(reason)` for an item dropped. Reasons are defined per adapter, for example `bad_probe`, `no_country`, `bad_series_header`, `bad_row`. A bad item is skipped. It does not fail the whole payload.

## Error codes

`AdapterErrorCode` is exactly one of three strings. Build a failure with the helpers in `result.ts`: `malformed(message)`, `unexpectedShape(message)` or `sourceError(message)`.

| Code               | Helper            | Meaning                                                                                                                                                                                   |
| ------------------ | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `malformed`        | `malformed`       | The input is text and it is not valid JSON. `readInput` returns it, and the adapter passes it on unchanged.                                                                               |
| `unexpected_shape` | `unexpectedShape` | The input parsed, but the top-level shape is wrong: not an object or list where one is required, a required key or column missing, a bad timestamp or times that are not in strict order. |
| `source_error`     | `sourceError`     | The source itself reports failure: an HTTP status outside 200 to 299 passed in `AdapterContext.httpStatus`, or an error or status field in the body.                                      |

Rules that hold across the adapters:

- Check `source_error` before reading the body. When the HTTP status is known and is not 200 to 299, return `source_error` and do not look at the payload.
- A source that cannot be reached is not evidence of an outage. `source_error` must stay apart from "devices went quiet".
- Use `readInput(input)` first. It accepts parsed JSON or text, and it returns `malformed` for text that does not parse.
- Guard every field with a type check. Wrong item shape inside a valid container is a skip, not an error. Wrong container shape is `unexpected_shape`.
- Wrap the body in `try/catch` where a parse of dates or numbers can throw, and fall back to `unexpected_shape`.

Where each code appears today:

| Adapter            | `malformed`     | `unexpected_shape`                                                                                             | `source_error`                 |
| ------------------ | --------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `ripe-atlas`       | via `readInput` | archive without `meta` and `objects`; connection log that is not an array                                      | not used                       |
| `ioda`             | via `readInput` | no `data` array or no `error` key; any unreadable response                                                     | `error` is not `null`          |
| `ripestat`         | via `readInput` | no status and `data.stats` list                                                                                | `status` is not `ok`           |
| `sensor-community` | via `readInput` | sensors, reports or live payload is not a list                                                                 | HTTP status outside 200 to 299 |
| `wspr`             | via `readInput` | receivers or reports not lists; payload without meta and data; meta without columns `t`, `rx_sign`, `loc`, `n` | HTTP status outside 200 to 299 |
| `energy-charts`    | via `readInput` | missing `unix_seconds` or data lists; times not strictly increasing; data not numbers and nulls                | HTTP status outside 200 to 299 |
| `ree`              | via `readInput` | no `values` list; bad `lastUpdate`; timestamps not strictly increasing                                         | HTTP status outside 200 to 299 |

Do not invent a fourth code. If a new case does not fit one of the three, report it instead of changing `AdapterErrorCode`.
