# Fixtures

Recorded payloads for tests and for the validation run. Tests never touch the network.

| Folder | What it holds | Committed |
| --- | --- | --- |
| `ripe-atlas/<event>/connections.json.gz` | Probe connect and disconnect events (measurement 7000) from five hours before the onset to three hours after | Yes |
| `ripe-atlas/<event>/probes.json.gz` | That day's probe archive: country, network and status of each probe | Yes |
| `ripe-atlas/<event>/connections.minus{1,2,3}w.json.gz`, `probes.minus{1,2,3}w.json.gz` | The same two files for the same hours one, two and three weeks earlier. They are the controls of the scoreboard | Yes |
| `ioda/<event>/<CC>.json`, `<CC>.minus{1,2,3}w.json` | Observatory signals for the same window and for the same hours one, two and three weeks earlier | No |
| `ripestat/<event>/<CC>.json` | Routed prefixes of the country over the same window | No |
| `sensor-community/<event>/sensors.json.gz`, `reports.json.gz` | Citizen air sensors of the area and the time of each of their readings in the window | Yes |
| `wspr/<event>/receivers.json.gz`, `reports.json.gz` | Amateur radio receivers of the area and the two-minute slots in which each one reported | Yes |
| `energy-charts/<event>/public_power.<cc>.json`, `frequency.json` | Generation and load of the country every 15 minutes, and the grid frequency of Continental Europe every second around the onset | Yes |
| `ree/<event>/demand.json` | Real, forecast and scheduled demand of mainland Spain every 5 minutes, as published by the operator | Yes |

`<event>` is an id from `reference/events.json`.

## How the files were made

They are field-reduced copies of the original responses. Structure and field names are unchanged, so the adapter that reads the live API reads these too.

- Connections keep `timestamp`, `prb_id`, `event` and `asn`. Controller names and address prefixes were dropped.
- Probes keep `id`, `country_code`, `asn_v4`, `status_name`, `is_anchor`, and `latitude` and `longitude` rounded to one decimal (about 11 km). Addresses, prefixes and tags were dropped. Only probes that were connected that day or appear in the connection log are kept.
- Sensor.Community: `sensors` keeps `sensor_id`, `sensor_type`, `location`, and `lat` and `lon` rounded to one decimal. `country` and `region` were added from the position, because the archive files do not carry them (the live API does). `reports` keeps `sensor_id` and `timestamp` in epoch seconds. Measured values were dropped: only the fact of reporting is used. The sample holds the sensors of the area that were still registered when the archive was read, not every sensor that existed that day.
- WSPR: `rx` is the call sign of the receiver as the source publishes it, trimmed and in upper case. Locators were cut to four characters. `reports` has one row per receiver and two-minute slot with the number of signals it reported.
- energy-charts: the responses as received.
- Red Eléctrica: the values as published, with the indicator name and the date of last update given by the source. Nothing was rescaled.
- Gzip files are written with a zero timestamp, so rebuilding them gives identical bytes.

The reference analysis run on these files gives exactly `reference/expected.json` and `reference/iberia-witnesses.json`. Run on the earlier-week files it gives `reference/earlier-weeks.json`.

## Licences

The MIT licence of this repository covers the code. The data here keeps the terms of its source: see `docs/SOURCES.md`.

- RIPE Atlas data: RIPE NCC, RIPE Atlas Service Terms and Conditions. Credit: "Data: RIPE Atlas (RIPE NCC)".
- Sensor.Community data: Database Contents License 1.0. This reduced sample stays under the same licence. Credit: "Data: Sensor.Community (DbCL 1.0 / ODbL)".
- WSPR data: from wspr.live, built on WSPRnet reports, for non-commercial use. Credit: "Data: wspr.live, from WSPRnet reports".
- energy-charts data: CC BY 4.0. Credit: "Data: energy-charts.info".
- Red Eléctrica de España: published for information, without commercial purpose, unaltered, with the source and the date of last update, as its legal notice asks.
- Flatline omits raw IODA and RIPEstat records and keeps any downloaded copies in git-ignored folders. The IODA documents reviewed did not establish a redistribution licence. RIPEstat’s terms restrict redistribution of its data. `npm run fixtures:fetch` downloads them from the owners' public APIs. Tests that need them are skipped with a clear message when they are absent.
