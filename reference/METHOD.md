# How the reference targets were computed

This is the exact procedure behind `expected.json`. An implementation that follows it on the files in `fixtures/` gets the same numbers.

Times are UTC epoch seconds. `onset` is `assumedOnsetUtc` from `events.json`. The window of an event is `[a, b)` with `a = onset - 5 h` and `b = onset + 3 h`.

## Probe statistic (RIPE Atlas)

Inputs: `fixtures/ripe-atlas/<event>/connections.json.gz` and `probes.json.gz`.

1. `country(probe)` is `country_code` in the probe archive. Probes without a country are ignored.
2. `probesConnected(zone)` is the number of archive probes of that country with `status_name == "Connected"`.
3. Keep the records with `event == "disconnect"` whose probe has a country.
4. Slide a 20-minute window in 5-minute steps: start `s = a, a + 300, …` while `s + 1200 <= b`. That gives 93 windows.
5. For each window: `count` is the number of distinct probes with a disconnect in `[s, s + 1200)`, and `operators` is the number of distinct non-null `asn` values among those records.
6. The peak is the window with the largest `count`. Ties go to the later window.
7. `peakDisconnected20min = count`, `peakWindowStartUtc = s`, `operatorsInPeak = operators`, `peakShare = count / probesConnected`, rounded to three decimals, or null when `probesConnected` is zero.
8. `baselineMedian20min` is the median of `count` over every fourth window (indices 0, 4, 8, …), which are the non-overlapping ones.

## Observatory statistic (IODA)

Inputs: `fixtures/ioda/<event>/<CC>.json` for the event, and `<CC>.minus1w.json`, `minus2w`, `minus3w` for the same hours one, two and three weeks earlier.

`data` is a list whose items are either a series or a list of series. For each series with numeric `values`, a `from` and a `step`:

1. `index(t) = max(0, floor((t - from) / step))`.
2. `pre` is `values[index(onset - 5 h) : index(onset - 30 min)]` and `post` is `values[index(onset - 30 min) : index(onset + 3 h)]`, nulls removed.
3. If both are non-empty and `median(pre)` is not zero, the result for that `datasource` is `min(post) / median(pre)`, rounded to three decimals.

Series whose values are lists or objects are skipped. `observatoryMinOverNormal` uses the event file. `observatoryNormalWeeks.minusKw` uses the file of week K with `onset - K × 7 days`.

## Routing statistic (RIPEstat)

Input: `fixtures/ripestat/<event>/<CC>.json`.

Points are `(timeline[0].starttime, value)` from `data.stats`, without nulls and `-1`. `pre` holds the points in `[onset - 5 h, onset - 30 min)` and `post` those in `[onset - 30 min, onset + 3 h)`. The result is `min(post) / median(pre)` rounded to three decimals, or null when either side is empty. `v4Prefixes` uses `v4_prefixes_ris` and `originNetworks` uses `asns_ris`.

## Heartbeat statistic (Sensor.Community, WSPR)

These witnesses do not say when a device goes down. A device reports while it is alive, and silence is the signal.

Inputs: `fixtures/sensor-community/<event>/sensors.json.gz` and `reports.json.gz`; `fixtures/wspr/<event>/receivers.json.gz` and `reports.json.gz`.

1. The device is the `location` for Sensor.Community (several sensors share one box) and the receiver for WSPR.
2. The zone of a device is its `region` when it has one, otherwise its `country`. A location takes the zone of its sensors.
3. `devices` is the number of devices of the zone in the archive.
4. `reportingBefore` is the number of devices with at least one report in `[onset - 60 min, onset)`.
5. `reportingAfter` is the number of those devices with at least one report in `[onset + 30 min, onset + 90 min)`.
6. `silentShare = 1 - reportingAfter / reportingBefore`, rounded to three decimals, or null when `reportingBefore` is zero.
7. `medianLastReportOffsetSeconds` is, over the devices counted in step 4 and not in step 5, the median of `lastReport - onset`, where `lastReport` is their last report before `onset + 30 min`. Null when there is no such device.

## Grid statistics (energy-charts, Red Eléctrica)

Inputs: `fixtures/energy-charts/<event>/public_power.<cc>.json` and `frequency.json`; `fixtures/ree/<event>/demand.json`.

For a series of `(t, value)` points: `pre` holds the non-null values in `[onset - 5 h, onset - 30 min)` and `post` those in `[onset - 30 min, onset + 3 h)`.

- `medianBefore = median(pre)`, `minAfter = min(post)`, `minOverNormal = minAfter / medianBefore` rounded to three decimals, or null when either side is empty or the median is zero.
- `missingAfter` is the number of null values in the `post` interval. A null is a value the source did not publish. It is never read as zero.
- energy-charts series are matched by their `name`: `Load`, `Nuclear`, `Solar`, `Wind onshore`, `Fossil gas`.
- Red Eléctrica uses the `real` value of each row.
- Frequency: `minHz` is the lowest value, `minAtUtc` the first second at which it occurs, `secondsFromOnset = minAtUtc - onset`, and `medianHz` the median of all non-null values in the file.

The median of an even number of values is the mean of the two central ones, here and in the heartbeat statistic. The statistics above this section use the definitions written in their own sections.

## Control

For each event, every country that is not in the event's list and has at least 10 connected probes is a control zone. Its value is the peak share from the probe statistic over the same window. `windows` counts these zones over all events and `zoneHours` is `windows × 8`.

`peakShareQuantiles` are read from the sorted list `x` of length `n`: `p50 = x[floor(n / 2)]`, `p90 = x[floor(0.9 n)]`, `p99 = x[floor(0.99 n)]`, `max = x[n - 1]`, each rounded to three decimals.

## Settings table

For each `minShare` in 0.05, 0.10, 0.20, 0.30 and each pair `(minProbes, minOperators)` in (3, 2) and (5, 3):

- `detected`: affected zones with `peakShare >= minShare`, `peakDisconnected20min >= minProbes` and `operatorsInPeak >= minOperators`, sorted by country code.
- `falseAlarms`: control zones that meet the same three conditions.

## Tolerances

Counts, window starts and lists must match exactly. Ratios must match within 0.02; in practice they match to the third decimal.

## Earlier-week controls

`earlier-weeks.json` repeats the probe statistic for each event and each `K` in 1, 2, 3, over `[onset - K × 7 days - 5 h, onset - K × 7 days + 3 h)`, with the files `fixtures/ripe-atlas/<event>/connections.minus<K>w.json.gz` and `probes.minus<K>w.json.gz`.

- A zone is every country with at least 10 probes with status `Connected` in that file, the countries of the event included.
- `windows` counts the zones over all events and weeks, and `zoneHours` is `windows × 8`.
- `settings` applies the same eight rows of thresholds as `expected.json` and counts the zones that meet them. Each one is a false alarm of that row unless a real outage is found for it.
- `highestPeaks` lists the 25 zones with the highest peak share, ordered by share, then event, week and country.

These weeks hold one witness only, the probes. A zone needs two independent blocks to reach `confirmed`, so these files can measure false `watch` levels but cannot, alone, measure false alerts.
