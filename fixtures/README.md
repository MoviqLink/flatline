# Fixtures

Recorded payloads for tests and for the validation run. Tests never touch the network.

| Folder | What it holds | Committed |
| --- | --- | --- |
| `ripe-atlas/<event>/connections.json.gz` | Probe connect and disconnect events (measurement 7000) from five hours before the onset to three hours after | Yes |
| `ripe-atlas/<event>/probes.json.gz` | That day's probe archive: country, network and status of each probe | Yes |
| `ioda/<event>/<CC>.json`, `<CC>.minus{1,2,3}w.json` | Observatory signals for the same window and for the same hours one, two and three weeks earlier | No |
| `ripestat/<event>/<CC>.json` | Routed prefixes of the country over the same window | No |

`<event>` is an id from `reference/events.json`.

## How the files were made

They are field-reduced copies of the original responses. Structure and field names are unchanged, so the adapter that reads the live API reads these too.

- Connections keep `timestamp`, `prb_id`, `event` and `asn`. Controller names and address prefixes were dropped.
- Probes keep `id`, `country_code`, `asn_v4`, `status_name`, `is_anchor`, and `latitude` and `longitude` rounded to one decimal (about 11 km). Addresses, prefixes and tags were dropped. Only probes that were connected that day or appear in the connection log are kept.
- Gzip files are written with a zero timestamp, so rebuilding them gives identical bytes.

The reference analysis run on these files gives exactly `reference/expected.json`.

## Licences

The MIT licence of this repository covers the code. The data here keeps the terms of its source: see `docs/SOURCES.md`.

- RIPE Atlas data: RIPE NCC, RIPE Atlas Service Terms and Conditions. Credit: "Data: RIPE Atlas (RIPE NCC)".
- IODA and RIPEstat do not allow redistribution, so their folders are git-ignored. `npm run fixtures:fetch` downloads them from the owners' public APIs. Tests that need them are skipped with a clear message when they are absent.
