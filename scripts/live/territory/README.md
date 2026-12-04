# Private territory inventory

The local preview serves only `territory/v1/index.json` and `territory/v1/countries/CC.json` from the private inventory directory. Each reading has its own cutoff in UTC epoch seconds. The source summaries give the earliest and latest actual observation for each country and source. An empty country has zero observed nodes or cells.

Run the importer with Node 24 and the existing checkout dependencies. It reads local JSON, gzipped JSON or bzip2-compressed JSON without fetching any source. Set `OUTPUT` to an untracked private directory outside the checkout.

```sh
node scripts/live/territory/ingest.ts "$PRIVATE_TERRITORY_DIR" 2026-12-03T21:21:00Z "$ARCHIVE_MANIFEST"
```

The manifest is a JSON array. Paths are relative to the manifest. Each record takes a `kind` and `file`. The available kinds and inputs are:

| Kind               | File                                                                     | Observations                                                     |
| ------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `metar`            | AWC METAR JSON for the reference stations                                | Included                                                         |
| `opensensemap`     | openSenseMap minimal box listing                                         | Included as the latest actual measurement on a fixed outdoor box |
| `wspr-locators`    | WSPR locator query JSON with columns locator, expected, reported, newest | Included                                                         |
| `ripe-inventory`   | RIPE Atlas daily probe archive with row dates and public status          | Included as a daily count of listed public probes                |
| `ripe-atlas`       | RIPE Atlas probe archive                                                 | `observations` path to the aggregate connection events JSON      |
| `ripe-events`      | Redacted individual Atlas 7000 events                                    | `probes` path to the matching dated probe catalogue              |
| `sensor-community` | Sensor.Community sensor inventory                                        | `observations` path to the timed sensor reports JSON             |
| `wspr-archive`     | WSPR receiver inventory with four-character locators                     | `observations` path to timed receiver spot counts                |

UTC epoch seconds in the archive refer to observations. For the daily RIPE Atlas inventory, `timePrecision: "day"` means the stamp marks the UTC date of the edition. State counts describe that edition. Individual public RIPE positions are rounded to 0.01° and use a stable local pseudonym. The step describes our rounding. The provider position accuracy remains unknown. Preserve `probe-key` alongside the journal to keep identifiers stable. Small cohorts within each reported state are suppressed. openSenseMap entries include measurements in the 24 hours ending with the most recent measurement in that archive. For a cell with an hourly cohort, `windowStartAt` gives the UTC hour and `observedAt` gives the most recent report included. METAR station IDs and coordinates come from the provider. A null accuracy means no accuracy is stated. Cell layers require at least three devices observed together. Individual outdoor environmental sites are rounded to 0.1° and use a local pseudonym. The archive capture date, when supplied, stays distinct from the measurement time. Sensor.Community channels at the same installation share a site timeline. The importer drops device identities and individual locations. The recent WSPR locator query reports receivers active in the preceding 20 minutes. The archived WSPR hourly cohorts also include the spot count. A past report can carry an explicit reporting state at that observation. Status at the inventory cutoff stays unknown unless a report supplies it at that time. A stable sequence of recent station reports can supply an estimated cadence. Missing reports supply no state.

Run the same command with new local archives and a later cutoff to append observations. Station reports are deduplicated by source, station and observation time. For a cell with an hourly cohort, the country view shows the most recent archived sample of that hour. Earlier partial samples and other observations are kept in the private `history.json`. Omit the manifest to regenerate the inventory at another cutoff from that journal. Recent observations appear in the preview, and earlier observations stay in the journal. Keep the journal and the manifest private and review source terms before publishing any inventory. The pilot and its files are independent of the live snapshot and detector.

An already authorized local run of the existing collector can append to the same journal. Use the existing connection guard and runtime profile for that run, and set \`FLATLINE_TERRITORY_DIR=../nodos-locales\` in its environment. This option reuses successful responses the run was already collecting. It sanitizes the data in memory and writes only the territorial files. A write failure leaves the live reading result independent. With the variable unset, the normal collector does not write or look at territory data.

To sanitize raw Atlas 7000 results that are already available locally, pipe the JSON into `capture-atlas-events.ts`. Pass the private output directory, the matching published probe catalogue, and the UTC start and end of the archived window. Save its stdout to a private JSON file and list it as `ripe-events` in the manifest. The program writes only pseudonyms, event kinds, timestamps and aggregate window metadata. The map can use an event’s archived `position` to keep its published location separate from the most recent inventory. A window describes the requested archive interval. Unobserved probe states remain unknown.

The [local watcher](CIVIL-STATIONS.md#local-fifteen-minute-watcher) imports ready manifests without contacting a source. The private journal keeps the event second and the source windows, including overlapping deliveries.
