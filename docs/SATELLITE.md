# Night satellite imagery

The live snapshot collects the NOAA-20 VIIRS Day/Night Band at-sensor radiance image from NASA GIBS. The image is a rendered browse product. Clouds and moonlight can alter the view. This product alone leaves electricity supply inconclusive. The collector does not send these images or values to the detector.

The live panel shows the most recent image the collector accepted for each watched country window. Windows are based on the Natural Earth shapes used in the map, with padding and adjustments for some nearby islands. The United States view covers the contiguous states. Each image includes nearby land and water within the rectangular window.

The UTC date comes from the requested daily product. The image response carries no timestamp for the individual acquisition or for cloud quality, so the record uses `acquiredAt: null`. A separate retrieval time records the snapshot when the image was obtained. It is not the time of the pass.

## Public observatory and static references

Open the Night observatory under Territorial monitor at `/monitor?vista=satelite`. The direct `/satelite` address also works. Both panels use the NOAA-20 VIIRS Day/Night Band browse layer in EPSG:4326. The current panel reads /live/satellite/index.json and the matching PNG. The reference comes from the static observatory directory. The page can show a reference before a current image becomes available.

The reference for each of the 30 countries is the pixel-by-pixel median of three earlier usable UTC product dates. The first release uses 1–3 December 2026. Input images share the live product's bounding box and 320-pixel maximum side. Some archived images in that same frame are area-resampled to those dimensions. The export accepts dates with at least 90% image coverage and excludes recorded events from the project catalogue for the country and date. It combines only pixels with at least two valid observations. These are comparison nights, and the selection does not certify local electricity supply or cloud-free conditions.

The [reference index](../apps/web/public/observatory/index.json) records the source, VIIRS layer and median method shared by all entries, plus each country's three dates and the SHA-256 of its PNG. The source credit applies to the inputs and the derived images. The comparison shows brightness changes. Clouds and moonlight affect them, so the images alone cannot confirm a power interruption.

## Collection and cost

- A live reading can check up to six images, including lookback requests, after it has a valid electricity reading. The night product has a maximum side of 320 pixels. The fetch checks PNG structure, dimensions and usable coverage.
- The collector checks the daily archive after its publication window. A retained image keeps its original product date and retrieval time. The browser requests the published PNGs on the same origin.

## Provenance

- [NASA GIBS API, acknowledgement](https://nasa-gibs.github.io/gibs-api-docs/#acknowledgement)
- [NASA GIBS metadata for the NOAA-20 VIIRS radiance layer](https://gibs.earthdata.nasa.gov/layer-metadata/v1.0/VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance.json)

We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS).
