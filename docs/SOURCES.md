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
- Interpretation: active probes show which network endpoints still respond. BGP shows which network routes are still announced. A drop in replies while routes remain visible is consistent with the pattern of an electrical outage. Flatline considers it alongside other evidence.

### RIPEstat — routed prefixes per country (RIPE NCC route collectors)

- `https://stat.ripe.net/data/country-routing-stats/data.json?resource=<cc>&starttime=<YYYY-MM-DDTHH:MM>&endtime=<...>&resolution=5m`
- `data.stats[]`: `timeline[0].starttime`, `v4_prefixes_ris`, `v6_prefixes_ris`, `asns_ris`. `-1` means no value. Points are irregular: a quiet period returns few of them, and two of the 17 reference zones (CU, LK) returned a single point.
- Cross-origin reads are allowed (`access-control-allow-origin: *`).
- The prefix counts describe visibility in BGP route collectors. Announcements can persist after local equipment stops responding. Flatline uses this difference when classifying a disruption.
- The RIPEstat Data API documentation offers `sourceapp` as an optional identifier for regular use.

### Sensor.Community — citizen air sensors

- Live, by country: `https://data.sensor.community/airrohr/v1/filter/country=<CC>` (CORS yes).
  - Response checked on 2 December 2026: a JSON array of readings. Each reading has `id`, `timestamp` (a UTC string, `YYYY-MM-DD HH:MM:SS`), `location` (`id` as a number, `country` as a two-letter code, `latitude`, `longitude` and `altitude` as strings, `exact_location`, `indoor`), `sensor` (`id`, `pin`, `sensor_type`), `sampling_rate` and `sensordatavalues`. The response carries no region.
- Archive, past years: `https://archive.sensor.community/<YYYY>/<YYYY-MM-DD>/<YYYY-MM-DD>_<type>_sensor_<id>.csv.gz`.
  - Semicolon-separated, with `sensor_id;sensor_type;location;lat;lon;timestamp;...`. One row about every 2.5 minutes.
  - The day index is large; request it with HTTP/1.1.
- Static files, all countries, used by the live reading: `https://data.sensor.community/static/v2/data.json` (one entry per sensor with a reading in the last five minutes) and `https://data.sensor.community/static/v2/data.24h.json` (one entry per sensor with a reading in the last 24 hours, with the time of its last one).
  - Checked on 3 December 2026: both have the shape of the live answer above, about 8.5 MB and 9 MB, not compressed by the server. The first is rewritten every minute, the second every five minutes.
  - The live reading counts, per watched zone, the locations of the first file (reporting) and the locations of either file (expected). It keeps the counts and nothing else: no reading, no position. This is not the engine's silence rule, which needs the history of each device; these counts are not weighed by the detector.
- A sensor has a `location` id shared by the devices in one box. Count locations, not sensors.

### WSPR — amateur radio receivers

- SQL over HTTP: `https://db1.wspr.live/?query=<SQL>`; table `wspr.rx` with `time, rx_sign, rx_lat, rx_lon, tx_sign, ...`. History since 2008.
- Count distinct `rx_sign` per 10-minute bin inside a bounding box.
- Query checked on 2 December 2026, for the last twenty minutes and for 28 April 2025: `SELECT toUnixTimestamp(time) AS t, rx_sign, substring(rx_loc, 1, 4) AS loc, count() AS n FROM wspr.rx WHERE time >= '<from>' AND time < '<to>' AND rx_lat > <south> AND rx_lat < <north> AND rx_lon > <west> AND rx_lon < <east> GROUP BY t, rx_sign, loc ORDER BY t, rx_sign FORMAT JSONCompact`.
  - The answer is an object with `meta`, `data`, `rows` and `statistics`. Each row is an array in the order of `meta`; `t` and `n` are numbers. With `FORMAT JSON` each row is an object instead.
- Aggregate used by the live reading, checked on 3 December 2026: `SELECT uniqExact(rx_sign) AS expected, uniqExactIf(rx_sign, time >= toDateTime(<end - 1200>)) AS reported, toUnixTimestamp(max(time)) AS newest FROM wspr.rx WHERE time >= toDateTime(<start>) AND time < toDateTime(<end>) FORMAT JSONCompact`, with the times as UTC epoch seconds over the eight hours of the reading.
  - One row of three numbers comes back, under 300 bytes: no call sign and no position leaves the source. A two-minute slot is complete in the table about five minutes after it starts, so the last slot of a window may be partial; the 20 minutes hold ten slots.
  - The live country count asks WSPR for the latest four-character locator of each distinct receiver, grouped by locator on the server. No receiver identifier leaves the source. It assigns a locator to one country only if its centre and corners agree on that country in Natural Earth. Unassigned receivers still count worldwide. The worldwide-only query above is a fallback.
  - The site allows 20 requests a minute on this interface and asks for queries that are fast to process. The live reading sends one every 15 minutes.
- Per receiver: group by `time, rx_sign` to get the two-minute slots in which each receiver reported. A receiver reports only when it decodes a signal, so short gaps are normal. The call sign (`rx_sign`) is the receiver's id. It is public, because the operator transmits it and the source publishes it, and it is the only key that follows a receiver from one request to the next. Keep it trimmed and in upper case, and add nothing about the operator.
- Caveat: counts dip at the top of every hour everywhere.

### Supplementary device coverage (outside the detector)

- NOAA/NWS Aviation Weather Center: `https://aviationweather.gov/api/data/metar?ids=<ICAO codes>&format=json`. One reference airport in each watched country. The feed gives observation epoch seconds (`obsTime`), its report station (`icaoId`) and public station coordinates. Use the most recent report from each requested airport. Airport reports can have backup power and communications. [API restrictions](https://aviationweather.gov/data/api/) and [NWS public-domain notice](https://www.weather.gov/disclaimer).
- openSenseMap: `https://api.opensensemap.org/boxes?minimal=true` lists boxes, their exposure, last observation and coordinates. Count unique fixed (indoor or outdoor) boxes by country with Natural Earth, and those whose last observation arrived within one hour. Inventory includes inactive boxes. Individual positions and names remain private, and supply and communications may vary by installation. [openSenseMap licence](https://sensebox.github.io/en/osem).

### OONI — volunteer network measurements

- `https://api.ooni.io/api/v1/aggregation?probe_cc=<CC>&since=<iso>&until=<iso>&time_grain=hour&axis_x=measurement_start_day`
- `result[]` with `measurement_start_day, measurement_count`. Hours with no measurements are absent, not zero. No CORS header.

## Grid data (official)

- Spain, demand every 5 minutes: `https://apidatos.ree.es/es/datos/demanda/demanda-tiempo-real?start_date=<iso>&end_date=<iso>&time_trunc=hour` → `included[].attributes.values[]`. CORS yes.
- Spain's generation by technology in real time is not in the official API of Red Eléctrica. Checked on 3 December 2026: `generacion/estructura-generacion` refuses `time_trunc=hour` ("El geo_limit nacional no admite el time_trunc hour para este widget", and the same for `peninsular`), and by day its last figure was of 26 November. The generation of Spain is read from energy-charts, like that of the other countries.
- Spain and other countries, generation by type and load every 15 minutes: `https://api.energy-charts.info/public_power?country=<cc>&start=<iso>&end=<iso>` → `unix_seconds[]`, `production_types[] { name, data[] }`. Missing values are null. CORS for its own site only.
- Energy-Charts public net production by fuel, load and commercial exchange: the v2 twin, `https://api.energy-charts.info/v2/public_power?country=<cc>&start=<iso>&end=<iso>`, supplies the same measures as v1 in timestamped rows. Read the timezone offset, the series descriptors and any unit override. Timestamps mark the start of the interval. Energy-Charts documents the default limit as two requests per minute per endpoint, shared by v1 and v2. See its [OpenAPI documentation](https://api.energy-charts.info/openapi.json).
- Energy-Charts installed power, `https://api.energy-charts.info/v2/installed_power?country=<cc>&time_step=yearly`, describes end-of-year capacity by technology. Convert GW to MW and exclude battery storage capacity in GWh from power figures. See its [OpenAPI documentation](https://api.energy-charts.info/openapi.json).
- France, demand and exchange with Spain every 15 minutes: `https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/eco2mix-national-cons-def/records` (`date_heure, consommation, ech_comm_espagne`). CORS yes.
- France, demand and generation by source in near real time, every 15 minutes, from the operator (RTE) through ODRE: `https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/eco2mix-national-tr/records?select=<fields>&where=<date_heure between two times>&order_by=date_heure&limit=100` → `results[]` with `date_heure, consommation, nucleaire, hydraulique, eolien, solaire, gaz, charbon, fioul, bioenergies, pompage, ech_physiques, destockage_batterie, stockage_batterie`, in megawatts. At most 100 rows a request. The rows of the day are listed ahead of time with null figures and filled later: measured on 3 December 2026, a row had its figures 18 to 22 minutes after the time it names. The detector uses only complete observed rows. The electricity panel reads the intraday forecast (`prevision_j`, MW), estimated production intensity (`taux_co2`, g CO₂/kWh), battery charge (`stockage_batterie`, negative MW) and battery discharge (`destockage_batterie`, positive MW) independently. Where a row has all measurements, the balance is generation plus battery discharge and net physical imports, less pumping and battery charging. ODRE's separate [annual installed capacity dataset](https://odre.opendatasoft.com/explore/dataset/parc-prod-par-filiere/) reports MW connected at 31 December. The fossil thermal total already includes oil, coal and gas.
- Great Britain, generation by fuel type every 5 minutes, from Elexon, no key: `https://data.elexon.co.uk/bmrs/api/v1/generation/outturn/summary?startTime=<iso>&endTime=<iso>&includeNegativeGeneration=true&format=json` → a list of `{ startTime, data[] { fuelType, generation } }`. Fuel types that start with `INT` are interconnectors, not generation; `PS` is pumped storage, below zero while it pumps. Measured on 3 December 2026: the newest row was 7 to 8 minutes old. On the same day the rows from 10:45 to 12:30 UTC held zero for every fuel type of the island and figures only for the interconnectors, and the raw series (`datasets/FUELINST`) had no record published in that time: a gap in the publication, not a fall. The live reading leaves out a row in which no fuel type of the island is above zero.
- Great Britain, demand every 5 minutes, from Elexon: `https://data.elexon.co.uk/bmrs/api/v1/generation/outturn?from=<iso>&to=<iso>&format=json` → `data[] { startTime, demand }`. Checked on the 95 rows of one window of 3 December 2026: the figure is the sum of the generation and of the flows of the interconnectors that import in the same five minutes; what the others export is not taken off, so it is from 1 to 4 % above what the island uses when it exports. The half-hourly outturn (`demand/outturn`) is published about 30 minutes after its half hour starts and is not read.
- Continental Europe frequency, 1 s: `https://api.energy-charts.info/frequency?region=DE-Freiburg&start=<iso>&end=<iso>`. CORS yes.
- Great Britain frequency, 15 s: `https://data.elexon.co.uk/bmrs/api/v1/system/frequency?from=<iso>&to=<iso>&format=json` → `data[]` with `measurementTime, frequency` (Hz). The live panel requests only the last half-hour and does not send this series to the detector.
- Great Britain, UK Power Networks *Live Faults*: `https://ukpowernetworks.opendatasoft.com/api/explore/v2.1/catalog/datasets/ukpn-live-faults/records`. This distributor covers parts of London, South East and East of England. The live reading requests counts grouped by type and status, then totals unplanned records whose status is 0, 1 or 2, the open statuses found in the December 2026 source check. Planned and restored records, overlapping grouped listings, incident identifiers, addresses, postcodes and positions are excluded. The dataset endpoint supplies its published update time. Both requests are bounded and made at most once per 15-minute snapshot. This count provides distributor context only.

## Context

- Space weather: `https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json`
- Earthquakes: `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson`
- US weather alerts: `https://api.weather.gov/alerts/active/count`
- Nighttime brightness: NOAA-20 VIIRS Day/Night Band from NASA GIBS. See the [product and reference method](SATELLITE.md).

## Supply record (official statistics, quoted)

The sheet of a zone quotes the official record of the continuity of its supply: the average minutes without supply per customer in one year and the average number of interruptions. The figures are in `apps/web/src/copy/supply-record.ts`, each with its year and what its publisher counts.

- **Europe, 2018**: CEER and ECRB, *7th Benchmarking Report on the Quality of Electricity and Gas Supply* (2022), Annex B, tables A 3 and A 10 (unplanned long interruptions, without exceptional events). <https://www.ceer.eu/wp-content/uploads/2024/04/7th-Benchmarking-Report-2022.pdf>. It is the latest edition; it has no later series. Belgium, Estonia, Finland, the Netherlands and Norway appear only in tables A 2 and A 9, which include exceptional events, and their record says so. Bulgaria and Slovakia have no national figure there and no record here.
- **United States, 2025**: U.S. Energy Information Administration, *Electric Power Annual*, Table 11.1 (sustained interruptions, without major event days). <https://www.eia.gov/electricity/annual/html/epa_11_01.html>.
- The years and the rules differ between publishers and between countries, so the records are not a ranking. The share of the year with supply is computed here from the minutes: one minus the minutes over the minutes of a year.

## Checked, live only (no history seen; would need recording)

- LoRaWAN gateways: `https://mapper.packetbroker.net/api/v2/gateways` (about 42 MB; `location`, `online`, `updatedAt`).
- Meshtastic nodes: `https://meshmap.net/nodes.json` (`batteryLevel` 101 means mains powered).
- Home seismographs: `https://data.raspberryshake.org/fdsnws/station/1/query?network=AM&level=station&format=text`.

## Terms of use and attribution (read on 2026-12-02)

Flatline is free, open source and non-commercial: no ads, no paid tier, no resale of data. Several sources allow non-commercial use only, so a commercial fork must clear them first. The MIT licence covers the code. Third-party data keeps the terms of its source.

| Source | Terms | What binds us | Credit line shown in the app | Recorded payloads in this repo |
| --- | --- | --- | --- | --- |
| RIPE Atlas | Service Terms and Conditions v3.5 | Data is public by design. Commercial use needs prior permission from the RIPE NCC. | Data: RIPE Atlas (RIPE NCC) | Yes, field-reduced |
| RIPEstat | RIPEstat Service Terms and Conditions, art. 3 | The terms restrict repackaging, compiling and redistributing the service and its data. They require notifying the RIPE NCC of research results and crediting the RIPE NCC and the data source when publishing those results. Commercial use requires written permission. | Data: RIPEstat (RIPE NCC) | No. Read from the source |
| IODA | The API carries a Georgia Tech Research Corporation copyright notice | The materials reviewed did not establish a licence to redistribute the data. The API software licence covers the code. | Data: IODA, Georgia Institute of Technology | No. Read from the source |
| Sensor.Community | Database Contents License 1.0, which refers to the ODbL | Attribution. A derived database stays under the same licence. The live API asks for a User-Agent that identifies the client. | Data: Sensor.Community (DbCL 1.0 / ODbL) | Trimmed samples, under their own licence |
| WSPR (wspr.live) | Notice on the site | No commercial or profit-oriented use. | Data: wspr.live, from WSPRnet reports | Reduced: receiver call sign, four-character locator, reports per slot |
| OONI | CC BY-NC-SA 4.0 | Non-commercial. Adapted data keeps the same licence. | Data: OONI (CC BY-NC-SA 4.0) | Aggregated counts only |
| NOAA/NWS Aviation Weather Center | U.S. public domain unless annotated otherwise | Credit NOAA/NWS. Preserve the meaning and do not imply endorsement. | Data: NOAA/NWS Aviation Weather Center | Station metadata and derived counts |
| openSenseMap / senseBox | Public Domain Dedication and License 1.0 | Credit the data source. | Data: openSenseMap / senseBox (PDDL 1.0) | Derived country counts only |
| Red Eléctrica de España | Legal notice of ree.es, section 5.1 | Publication for information and without commercial purpose is allowed. Name the source, do not alter the meaning, state the date of last update, never use its logos. | Source: Red Eléctrica de España. Last updated <date> | Cited values, with the date of last update |
| energy-charts API | CC BY 4.0 unless the response has a `license` field | Attribution. Default limit: 2 requests per minute. | Data: energy-charts.info | Yes |
| RTE / ODRE | Licence Ouverte 2.0 | Name the source and the date of last update. | Source: RTE, ODRE. Last updated <date> | Yes |
| RTE / ODRE annual installed capacity | Licence Ouverte 2.0 | Name RTE and the dataset's last update. | Source: RTE, ODRE. Last updated <date> | Yes |
| Elexon BMRS | BMRS data licence | Use the literal credit. | Contains BMRS data © Elexon Limited copyright and database right <year> | Yes |
| UK Power Networks | CC BY 4.0, [portal terms](https://ukpowernetworks.opendatasoft.com/terms/terms-and-conditions/) | Show the publisher, dataset, its [URL](https://ukpowernetworks.opendatasoft.com/explore/dataset/ukpn-live-faults/) and last published update. | UK Power Networks, Live Faults, dataset URL, last published update (CC BY 4.0) | No raw filings. One aggregate in the reading. |
| CEER and ECRB, 7th Benchmarking Report (2022) | No licence statement in the report | Single published figures are quoted as facts, each with its publisher, year and scope. The tables are not reproduced. | Council of European Energy Regulators (CEER) and ECRB, 7th Benchmarking Report on the Quality of Electricity and Gas Supply (2022), Annex B | No. Quoted figures only |
| U.S. Energy Information Administration | "Copyrights and Reuse" page: U.S. government publications are in the public domain | Acknowledge the source with the publication date. | U.S. Energy Information Administration (EIA), Electric Power Annual, Table 11.1 | No. Quoted figures only |
| Natural Earth, `world-atlas` | Public domain; ISC for the package | Keep the ISC notice. | Made with Natural Earth | Through the npm package |
| OpenStreetMap | Open Database Licence (ODbL) 1.0 | Credit OpenStreetMap contributors. The private preview uses a Barcelona street subset from the locally archived Barcelona Bus Map edition of 9 September 2026. | © OpenStreetMap contributors | Private preview only |
| Locally operated UPS via Network UPS Tools | [NUT distribution COPYING](https://raw.githubusercontent.com/networkupstools/nut/master/COPYING) and [the read-only `upsc` client manual](https://networkupstools.org/docs/man/upsc.html) | Invoke the separately installed client without bundling its code. The run reads a single UPS status variable on the operator’s own machine. | Local UPS via Network UPS Tools | No. Synthetic flags in tests only |
| NASA Global Imagery Browse Services, NOAA-20 VIIRS | [NASA GIBS acknowledgement and open data policy](https://nasa-gibs.github.io/gibs-api-docs/#acknowledgement) | Public rendered imagery with the requested acknowledgement. No source logo. | We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS). | Derived three-night reference PNGs and their dates and hashes are committed. The latest dated PNG per zone is served with the live reading. |

Not used: Cloudflare Radar (CC BY-NC 4.0 and an API token). The live-only sources further up have no terms on record yet and stay out until they do.

Article 3.2 of the RIPEstat terms specifies attribution to the RIPE NCC and to the underlying data source when it differs. Article 3.3 sets restrictions on redistribution and commercial use. [RIPEstat Service Terms and Conditions, article 3](https://www.ripe.net/about-us/legal/ripestat-service-terms-and-conditions/#article-3-use-of-the-ripestat-service).

The IODA archive reviewed here contains the public API documentation and a separate licence for its source code. [IODA API documentation](https://api.ioda.inetintel.cc.gatech.edu/v2/), [IODA API software](https://github.com/InetIntel/ioda-api).

Flatline reads IODA and RIPEstat from the owners’ public APIs. The app and scoreboard show Flatline’s own results with source credits and omit raw responses and series. `fixtures/ioda/` and `fixtures/ripestat/` are git-ignored; `npm run fixtures:fetch` fills them for local validation.
