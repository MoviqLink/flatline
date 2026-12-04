# Civil stations in the private territorial preview

## AWC METAR observations

The Aviation Weather Center [Data API documentation](https://aviationweather.gov/data/api/#cache) lists two public bulk files. The METAR CSV contains the most recent report from each station. The JSON station list includes the station code, country and published position. Importing the CSV enriches only the private territorial journal.

Use a new archive directory for each capture. Run retrieval through the approved connection guard and generic profile. Stop after a transport failure and preserve the previous capture. Keep the station catalogue for the day and reuse it for later reports. The catalogue updates daily and the report cache updates each minute. A single report download every fifteen minutes is enough for the local preview. The API also supports queries for named groups of station codes, returning at most 400 records per request. Bulk avoids issuing those country-by-country requests.

```sh
/usr/bin/curl -q -K "$HOME/.curlrc" --proto '=https' --retry 0 --connect-timeout 8 \
  --max-time 25 --max-filesize 10000000 --fail --silent --show-error \
  --output metars.cache.csv.gz https://aviationweather.gov/data/cache/metars.cache.csv.gz
/usr/bin/curl -q -K "$HOME/.curlrc" --proto '=https' --retry 0 --connect-timeout 8 \
  --max-time 25 --max-filesize 10000000 --fail --silent --show-error \
  --output stations.cache.json.gz https://aviationweather.gov/data/cache/stations.cache.json.gz
/usr/bin/gzip -t metars.cache.csv.gz stations.cache.json.gz
```

Add a manifest entry with `kind` set to `metar-bulk`, `file` pointing to the METAR CSV archive, and `stations` pointing to the official JSON station catalogue. Both paths are relative to the manifest. Run `ingest.ts OUTPUT UTC_CUTOFF MANIFEST.json` with UTC at or after the last report to include. Repeated processing deduplicates station and time. Country comes from the catalogue. When a report lacks valid coordinates the importer uses the catalogue only if it has a valid published point.

Each record retains the UTC observation, METAR or SPECI report type, numeric weather values and the provider quality flags. For a field such as `no_signal` the flag stays part of the weather report. It gives no connectivity or electrical state. A late or absent report supplies no state. Altimeter values remain available in the original inches of mercury, with the displayed hectopascal conversion rounded to a tenth. A plus sign on visibility is a lower bound. Reference reports from the JSON endpoint and bulk reports use the same station identifier. AWC describes its own material as U.S. public domain unless annotated otherwise. This import can work exclusively on files already saved to the Mac.

## FDSN seismic catalogue

Run `catalog-shake.ts OUTPUT STATIONS.txt` on an archived Raspberry Shake text response from the provider's FDSN station service. The command writes `raspberry-shake-catalogue.json` alongside the private journal. It preserves one entry per station in the watched countries. It assigns country from the original position, rounds coordinates to a quarter degree and keeps a stable local pseudonym. Dates describe station metadata epochs. The catalogue stays out of observation history, signal status and device totals. Keep the provider's original file separate and review its redistribution terms before sharing any catalogue. The source identifier is Raspberry Shake AM, DOI 10.7914/SN/AM.

## Local fifteen-minute watcher

`watch-local.ts OUTPUT INBOX` checks a private inbox at startup and every fifteen minutes. It accepts ready manifests named `YYYY-MM-DDTHH-mm-ssZ.json`. Write the local captures first and rename a temporary manifest into the ready filename as the last step. Manifest paths are relative to the manifest. Keep the referenced files intact after receipt. Run with `--once` for one pass, including from the existing local scheduler.

For individual Atlas 7000 events, use the local redactor and the dated probe catalogue as described in [Private territory inventory](README.md), then add a `ripe-events` entry to the manifest. The watcher writes a private receipt after successful import. It accepts older manifests when they arrive late, preserves the current publication cut-off and retains each observed second and its source windows. Opposite events for one probe in the same second are stored as two directions with the state left open. An unchanged manifest with an existing receipt is skipped. When upgrading from the filename checkpoint, manifests still in the inbox are checked once against the existing journal. A failing manifest does not block the rest and is retried at the next pass.

The watcher reads disk only. New observations require an added local archive or an independently authorized collector writing to the same journal. The existing `FLATLINE_TERRITORY_DIR` option on a local `live:snapshot` run reuses public RIPE Atlas, openSenseMap and Sensor.Community responses and the JSON METAR reference-station result. Global METAR observations arrive through the bulk archive above. The hosted live scheduler cannot update a private Mac directory.

In the verified bulk capture, one METAR refresh used 266,080 compressed bytes. At one request every fifteen minutes that is 96 requests and about 25.5 MB per day at the same size, plus one catalogue request of 359,466 compressed bytes a day. Actual sizes vary. A local watcher pass without new manifests sends zero requests. The other on-disk civilian inputs reuse archived or already-authorized reads. The Raspberry Shake catalogue requires no scheduled network poll.
