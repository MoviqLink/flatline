# Local basemap labels

`/basemap/CC.json` supplies optional reference labels for each of the 30 countries. The existing country and region geometries remain the outline layers. These files are static and require no tile server or network request beyond the host serving the page.

Each label includes `name`, optional translations in `names`, `lon`, `lat`, `kind`, `rank`, `minZoom` and `source`. Smaller ranks identify labels to place first. `kind` distinguishes a city reference from a region or another administrative division. Coordinates for an administrative feature are label anchors. A region can use the location of one of its constituent divisions. This is separate from the position of a population centre.

The `attribution` list records each input's public domain status and SHA-256 digest. The current inputs are the local Natural Earth 1:10m Admin 1 archive kept from October 2026 and the Mac's `zone.tab` from IANA tzdb 2026f. IANA publishes reference locations for civil time and offers selective coverage of cities. France has Paris plus 13 metropolitan region names and departmental labels. The city layer is selective and its ranks control display priority. The two sources place Paris within roughly one kilometre of one another.

The local Natural Earth land layers contain a Caspian Sea interior ring outside the watch list and no named river or lake layer for these countries. `water` is currently an empty GeoJSON FeatureCollection and `waterCoverage` is `unavailable-local`. Coastlines come from the existing country basemap.

Regenerate from the saved inputs without going online.

```sh
python3 apps/web/build/basemap.py "$NATURAL_EARTH_ADMIN1" \
  /usr/share/zoneinfo/zone.tab scripts/live/zones.json /tmp/flatline-basemap \
  --tz-version 2026f
```

## Barcelona metropolitan streets

The shared MapLibre style adds geographically bounded street detail from zoom 14. It displays the labels from zoom 15, using local fonts. At national and globe scales the layer requests no archive, so country outlines and local labels are available independently of street detail. The renderer reads one same-origin file, `/basemap/streets/barcelona.json`, when first needed. It uses native zoom-14 geometry and overzooms it for later views.

The archive contains 402 encoded vector tiles from 7,691 named street lines in the public Barcelona Bus Map project's saved `street-names.geojson`. The adjacent `streets.geojson` classifies the original lines. The importer keeps names classified only as bus streets, removing rail and tram alignments. Its metadata records a build time of 9 September 2026 at 10:37 UTC. The project pipeline identifies Geofabrik OSM as the road source. The raw survey or OSM update times of individual ways are not recorded in this export. The data cover a subset of named streets in Barcelona and nearby municipalities. Parts of greater Catalonia and the other countries have overview detail only.

Credit belongs to [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The map source links to the central Credits section. The supplied archive carries the source SHA and preserves names and geometry, with no transit-route metadata. The separate local Geofabrik OSM extract has a replication timestamp of 4 November 2026 at 21:21 UTC. The existing regional routing-graph files use their own binary format. The street layer ships the metropolitan vector archive described above.

Rebuild the local vector archive from the public project's saved GeoJSON files and edition metadata.

```sh
node apps/web/build/atlas-streets.mjs "$STREET_NAMES_GEOJSON" "$CLASSIFIED_STREETS_GEOJSON" "$STREET_SOURCE_META" \
  /tmp/barcelona.json
```

A useful check point is Plaça de Catalunya / Passeig de Gràcia at longitude `2.1699` and latitude `41.3889`. Zoom to 16 or 17 to read the street names.
