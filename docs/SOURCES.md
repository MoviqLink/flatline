# Open sources

Every endpoint below was called by hand during the reference analysis. None needs an API key. "CORS" means a browser can read it directly.

## Witnesses with history (used for replays)

### RIPE Atlas probes — volunteer measurement devices in homes and offices

- Connection log: `https://atlas.ripe.net/api/v2/measurements/7000/results/?start=<epoch>&stop=<epoch>&format=json`
  - Array of `{ prb_id, event: "connect" | "disconnect", timestamp, asn, controller }`.
  - History goes back at least to 2022. About 1,900 events per hour worldwide on a quiet day.
- Probe metadata by day: `https://ftp.ripe.net/ripe/atlas/probes/archive/YYYY/MM/YYYYMMDD.json.bz2`, latest at `.../archive/meta-latest`.
  - `objects[]` with `id, country_code, asn_v4, status_name, latitude, longitude, is_anchor`. Use `status_name == "Connected"` for the denominator.
- Live probe list by area: `https://atlas.ripe.net/api/v2/probes/?radius=<lat>,<lon>:<km>`.
- CORS: reflects the origin.
- Caveat: probes in some countries disconnect in bulk for reasons unrelated to power.

### IODA — internet outage observatory (Georgia Tech)

- Signals: `https://api.ioda.inetintel.cc.gatech.edu/v2/signals/raw/country/<CC>?from=<epoch>&until=<epoch>`
  - `data[][]` of `{ datasource, from, step, values[] }`. Datasources seen: `ping-slash24` (active probing, 600 s), `bgp` (routes, 300 s), `merit-nt` (telescope, 300 s), `gtr` and `gtr-norm` (search traffic, 1800 s). Some series hold nested arrays; skip those.
- Alerts for every country in one call: `/v2/outages/alerts?from=&until=&entityType=country`.
- Regions of a country: `/v2/entities/query?entityType=region&relatedTo=country/<CC>`.
- CORS: yes. 253 countries and territories.
- Key behaviour: in an electrical blackout `ping-slash24` falls and `bgp` stays flat.

### RIPEstat — routed prefixes per country (RIPE NCC route collectors)

- `https://stat.ripe.net/data/country-routing-stats/data.json?resource=<cc>&starttime=<YYYY-MM-DDTHH:MM>&endtime=<...>&resolution=5m`
- `data.stats[]`: `timeline[0].starttime`, `v4_prefixes_ris`, `v6_prefixes_ris`, `asns_ris`. `-1` means no value. Points are irregular: a quiet period returns few of them, and two of the 17 reference zones (CU, LK) returned a single point.
- Cross-origin reads are allowed (`access-control-allow-origin: *`).
- This is the "routes intact" half of the attribution signature. Iberian blackout, Spain: 15,908 prefixes two minutes before the cascade ended, 15,511 at +27 min, 14,175 at +3 h 27 min. The edge goes dark at once; routes erode slowly as batteries run out.
- Pass `sourceapp=<project id>` on regular use.

### Sensor.Community — citizen air sensors

- Live, by country: `https://data.sensor.community/airrohr/v1/filter/country=<CC>` (CORS yes).
  - Response checked on 2 December 2026: a JSON array of readings. Each reading has `id`, `timestamp` (a UTC string, `YYYY-MM-DD HH:MM:SS`), `location` (`id` as a number, `country` as a two-letter code, `latitude`, `longitude` and `altitude` as strings, `exact_location`, `indoor`), `sensor` (`id`, `pin`, `sensor_type`), `sampling_rate` and `sensordatavalues`. The response carries no region.
- Archive, past years: `https://archive.sensor.community/<YYYY>/<YYYY-MM-DD>/<YYYY-MM-DD>_<type>_sensor_<id>.csv.gz`.
  - Semicolon-separated, with `sensor_id;sensor_type;location;lat;lon;timestamp;...`. One row about every 2.5 minutes.
  - The day index is large; request it with HTTP/1.1.
- A sensor has a `location` id shared by the devices in one box. Count locations, not sensors.

### WSPR — amateur radio receivers

- SQL over HTTP: `https://db1.wspr.live/?query=<SQL>`; table `wspr.rx` with `time, rx_sign, rx_lat, rx_lon, tx_sign, ...`. History since 2008.
- Count distinct `rx_sign` per 10-minute bin inside a bounding box.
- Query checked on 2 December 2026, for the last twenty minutes and for 28 April 2025: `SELECT toUnixTimestamp(time) AS t, rx_sign, substring(rx_loc, 1, 4) AS loc, count() AS n FROM wspr.rx WHERE time >= '<from>' AND time < '<to>' AND rx_lat > <south> AND rx_lat < <north> AND rx_lon > <west> AND rx_lon < <east> GROUP BY t, rx_sign, loc ORDER BY t, rx_sign FORMAT JSONCompact`.
  - The answer is an object with `meta`, `data`, `rows` and `statistics`. Each row is an array in the order of `meta`; `t` and `n` are numbers. With `FORMAT JSON` each row is an object instead.
- Per receiver: group by `time, rx_sign` to get the two-minute slots in which each receiver reported. A receiver reports only when it decodes a signal, so short gaps are normal. The call sign (`rx_sign`) is the receiver's id. It is public, because the operator transmits it and the source publishes it, and it is the only key that follows a receiver from one request to the next. Keep it trimmed and in upper case, and add nothing about the operator.
- Caveat: counts dip at the top of every hour everywhere.

### OONI — volunteer network measurements

- `https://api.ooni.io/api/v1/aggregation?probe_cc=<CC>&since=<iso>&until=<iso>&time_grain=hour&axis_x=measurement_start_day`
- `result[]` with `measurement_start_day, measurement_count`. Hours with no measurements are absent, not zero. No CORS header.

## Grid data (official)

- Spain, demand every 5 minutes: `https://apidatos.ree.es/es/datos/demanda/demanda-tiempo-real?start_date=<iso>&end_date=<iso>&time_trunc=hour` → `included[].attributes.values[]`. CORS yes.
- Spain and other countries, generation by type and load every 15 minutes: `https://api.energy-charts.info/public_power?country=<cc>&start=<iso>&end=<iso>` → `unix_seconds[]`, `production_types[] { name, data[] }`. Missing values are null. CORS for its own site only.
- France, demand and exchange with Spain every 15 minutes: `https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/eco2mix-national-cons-def/records` (`date_heure, consommation, ech_comm_espagne`). CORS yes.
- Continental Europe frequency, 1 s: `https://api.energy-charts.info/frequency?region=DE-Freiburg&start=<iso>&end=<iso>`. CORS yes.
- Great Britain frequency, 15 s: `https://data.elexon.co.uk/bmrs/api/v1/datasets/FREQ?format=json`. CORS yes.
- Great Britain, live faults of one distributor: `https://ukpowernetworks.opendatasoft.com/api/explore/v2.1/catalog/datasets/ukpn-live-faults/records`. Ground truth for small outages.

## Context

- Space weather: `https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json`
- Earthquakes: `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson`
- US weather alerts: `https://api.weather.gov/alerts/active/count`
- Night lights tiles (confirmation the next night): `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/VIIRS_SNPP_DayNightBand_At_Sensor_Radiance/default/<YYYY-MM-DD>/500m/<z>/<y>/<x>.png`

## Checked, live only (no history seen; would need recording)

- LoRaWAN gateways: `https://mapper.packetbroker.net/api/v2/gateways` (about 42 MB; `location`, `online`, `updatedAt`).
- Meshtastic nodes: `https://meshmap.net/nodes.json` (`batteryLevel` 101 means mains powered).
- Home seismographs: `https://data.raspberryshake.org/fdsnws/station/1/query?network=AM&level=station&format=text`.

## Terms of use and attribution (read on 2026-12-02)

Flatline is free, open source and non-commercial: no ads, no paid tier, no resale of data. Several sources allow non-commercial use only, so a commercial fork must clear them first. The MIT licence covers the code. Third-party data keeps the terms of its source.

| Source | Terms | What binds us | Credit line shown in the app | Recorded payloads in this repo |
| --- | --- | --- | --- | --- |
| RIPE Atlas | Service Terms and Conditions v3.5 | Data is public by design. Commercial use needs prior permission from the RIPE NCC. | Data: RIPE Atlas (RIPE NCC) | Yes, field-reduced |
| RIPEstat | Service Terms and Conditions, art. 3 | For network analysis, monitoring and research. Attribute the RIPE NCC. No re-packaging or redistribution of the data. | Data: RIPEstat (RIPE NCC) | No. Read from the source |
| IODA | None published. Every response says "Copyright (c) 2021-2025 Georgia Tech Research Corporation. All Rights Reserved." | No licence to redistribute. | Data: IODA, Georgia Institute of Technology | No. Read from the source |
| Sensor.Community | Database Contents License 1.0, which refers to the ODbL | Attribution. A derived database stays under the same licence. The live API asks for a User-Agent that identifies the client. | Data: Sensor.Community (DbCL 1.0 / ODbL) | Trimmed samples, under their own licence |
| WSPR (wspr.live) | Notice on the site | No commercial or profit-oriented use. | Data: wspr.live, from WSPRnet reports | Reduced: receiver call sign, four-character locator, reports per slot |
| OONI | CC BY-NC-SA 4.0 | Non-commercial. Adapted data keeps the same licence. | Data: OONI (CC BY-NC-SA 4.0) | Aggregated counts only |
| Red Eléctrica de España | Legal notice of ree.es, section 5.1 | Publication for information and without commercial purpose is allowed. Name the source, do not alter the meaning, state the date of last update, never use its logos. | Source: Red Eléctrica de España. Last updated <date> | Cited values, with the date of last update |
| energy-charts API | CC BY 4.0 unless the response has a `license` field | Attribution. Default limit: 2 requests per minute. | Data: energy-charts.info | Yes |
| RTE / ODRE | Licence Ouverte 2.0 | Name the source and the date of last update. | Source: RTE, ODRE. Last updated <date> | Yes |
| Elexon BMRS | BMRS data licence | Use the literal credit. | Contains BMRS data © Elexon Limited copyright and database right <year> | Yes |
| UK Power Networks | CC BY 4.0 | Attribution. | Data: UK Power Networks (CC BY 4.0) | Yes |
| Natural Earth, `world-atlas` | Public domain; ISC for the package | Keep the ISC notice. | Made with Natural Earth | Through the npm package |

Not used: Cloudflare Radar (CC BY-NC 4.0 and an API token). The live-only sources further up have no terms on record yet and stay out until they do.

How the "read from the source" rule works: the browser or a script fetches those payloads from the owner's public API. Nothing of theirs is committed. The scoreboard publishes only the figures the engine computes from them, with the credit line. `fixtures/ioda/` and `fixtures/ripestat/` are git-ignored; `npm run fixtures:fetch` fills them for anyone who wants to rerun the validation.
