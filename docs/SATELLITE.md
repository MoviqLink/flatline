# Night satellite imagery

The live snapshot collects the NOAA-20 VIIRS Day/Night Band at-sensor radiance image from NASA GIBS. The image is a rendered browse product. Clouds and moonlight can alter the view. This product alone leaves electricity supply inconclusive. The collector does not send these images or values to the detector.

The live panel shows the most recent image the collector accepted for each watched country window. Windows are based on the Natural Earth shapes used in the map, with padding and adjustments for some nearby islands. The United States view covers the contiguous states. Each image includes nearby land and water within the rectangular window.

The UTC date comes from the requested daily product. The image response carries no timestamp for the individual acquisition or for cloud quality, so the record uses `acquiredAt: null`. A separate retrieval time records the snapshot when the image was obtained. It is not the time of the pass.

## Collection and cost

- The existing fifteen-minute run can check up to six images after it has a valid electricity reading. This includes any fallback attempts. Each NASA request has a four-second deadline and a maximum retained payload of 192 KiB. Images are at most 320 pixels along their longest side.
- The collector checks the day's archive from noon UTC for European windows and from 18:00 UTC for the contiguous United States. These are conservative collection times, not pass times. Each stored zone is normally fetched once for a day. On the first attempt without any prior image, the previous day can be tried within the same request budget.
- A blank tile, missing coverage or invalid image leaves the previous valid image in place. A missing day is retried after one hour, and a source failure pauses all NASA requests for one hour. A retained image keeps its original date and retrieval time. The browser labels an image three UTC days old or more as older archive imagery.
- The output has one PNG per zone and a small index. The hard image payload ceiling is 5.625 MiB for thirty countries, with just under 1.125 MiB per pass. The tested 320-pixel-wide Iberian fixture occupied about 52 KiB. There are no additional browser requests to NASA. The existing Worker serves the index and images under the same-origin `/live/satellite/` paths.

## Provenance

- [NASA GIBS API, acknowledgement](https://nasa-gibs.github.io/gibs-api-docs/#acknowledgement)
- [NASA GIBS metadata for the NOAA-20 VIIRS radiance layer](https://gibs.earthdata.nasa.gov/layer-metadata/v1.0/VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance.json)
