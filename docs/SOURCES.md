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

### Sensor.Community — citizen air sensors

- Live, by country: `https://data.sensor.community/airrohr/v1/filter/country=<CC>` (CORS yes).
- Archive, past years: `https://archive.sensor.community/<YYYY>/<YYYY-MM-DD>/<YYYY-MM-DD>_<type>_sensor_<id>.csv.gz`.
  - Semicolon-separated, with `sensor_id;sensor_type;location;lat;lon;timestamp;...`. One row about every 2.5 minutes.
  - The day index is large; request it with HTTP/1.1.
- A sensor has a `location` id shared by the devices in one box. Count locations, not sensors.

### WSPR — amateur radio receivers

- SQL over HTTP: `https://db1.wspr.live/?query=<SQL>`; table `wspr.rx` with `time, rx_sign, rx_lat, rx_lon, tx_sign, ...`. History since 2008.
- Count distinct `rx_sign` per 10-minute bin inside a bounding box.
- Caveat: counts dip at the top of every hour everywhere.

### OONI — volunteer network measurements

- `https://api.ooni.io/api/v1/aggregation?probe_cc=<CC>&since=<iso>&until=<iso>&time_grain=hour&axis_x=measurement_start_day`
- `result[]` with `measurement_start_day, measurement_count`. Hours with no measurements are absent, not zero. No CORS header.

## Grid data (official)

- Spain, demand every 5 minutes: `https://apidatos.ree.es/es/datos/demanda/demanda-tiempo-real?start_date=<iso>&end_date=<iso>&time_trunc=hour` → `included[].attributes.values[]`. CORS yes.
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

## Before publishing

Read and respect each source's terms of use and attribution rules. This has not been done yet.
