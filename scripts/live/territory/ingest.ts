import { dirname, resolve } from "node:path";
import { countryLookup } from "../country-lookup.ts";
import { readWatchList } from "../watch-list.ts";
import { readFile, readText } from "./archive-input.ts";
import { atlasPositions, readRedactedAtlas } from "./atlas-event-archive.ts";
import { readDailyProbes } from "./atlas-probes.ts";
import { readBoxPoints } from "./civil-sensors.ts";
import { readMetarBulk } from "./metar-bulk.ts";
import { readSensorCsv } from "./sensor-csv.ts";
import { probeIds, sensorIds } from "./probe-key.ts";
import { readAtlasInventory } from "./atlas-inventory.ts";
import { readAtlas, readSensorCommunity, readWsprArchive } from "./archive.ts";
import { makeTerritory, mergeHistory } from "./dataset.ts";
import { isRow, epoch, type Entry } from "./model.ts";
import { readBoxes, readMetar, readWsprLocators } from "./recent.ts";
import { writeTerritory } from "./storage.ts";

function readManifest(
  path: string,
  output: string,
  countries: string[],
  cutoffAt: number,
): Entry[] {
  const manifest = readFile(path);
  if (!Array.isArray(manifest))
    throw new Error("The manifest must be an array of archive records.");
  const lookup = countryLookup(countries);
  const cached = new Map<string, string | null>();
  const find: typeof lookup = (point) => {
    const key = point.join(",");
    const known = cached.get(key);
    if (known !== undefined) return known;
    const match = lookup(point);
    cached.set(key, match);
    return match;
  };
  let sensorPseudonyms: ReturnType<typeof sensorIds> | undefined;
  const identifySensor = () => (sensorPseudonyms ??= sensorIds(output));
  const origin = dirname(resolve(path));
  return (manifest as unknown[]).flatMap((record) => {
    if (!isRow(record) || typeof record["file"] !== "string")
      throw new Error("Each manifest record must provide an archive file.");
    const file = resolve(origin, record["file"]);
    if (record["kind"] === "sensor-community-csv") {
      if (record["outdoor"] !== true) throw new Error("Sensor CSVs must be marked as outdoor.");
      return readSensorCsv(readText(file), cutoffAt, find, identifySensor());
    }
    if (record["kind"] === "metar-bulk") {
      const stations = record["stations"];
      if (typeof stations !== "string")
        throw new Error("Bulk METAR requires an AWC station catalogue.");
      return readMetarBulk(
        readText(file),
        readFile(resolve(origin, stations)),
        cutoffAt,
        countries,
      );
    }
    const archive = readFile(file);
    switch (record["kind"]) {
      case "metar":
        return readMetar(archive, cutoffAt);
      case "opensensemap":
        return [
          ...readBoxes(archive, cutoffAt, find),
          ...readBoxPoints(
            archive,
            cutoffAt,
            find,
            identifySensor(),
            epoch(record["capturedAt"]) ?? undefined,
          ),
        ];
      case "wspr-locators":
        return readWsprLocators(archive, cutoffAt, find);
      case "ripe-inventory":
        return [
          ...readAtlasInventory(archive, cutoffAt, find),
          ...readDailyProbes(archive, cutoffAt, new Set(countries), probeIds(output)),
        ];
      case "ripe-events": {
        const name = record["probes"];
        if (typeof name !== "string")
          throw new Error("An Atlas event archive needs its dated probe catalogue.");
        const positions = atlasPositions(
          readFile(resolve(origin, name)),
          cutoffAt,
          new Set(countries),
          probeIds(output),
        );
        return readRedactedAtlas(archive, positions, cutoffAt);
      }
      case "ripe-atlas":
      case "sensor-community":
      case "wspr-archive": {
        const name = record["observations"];
        if (typeof name !== "string")
          throw new Error("The archive entry must provide an observations file.");
        const reports = readFile(resolve(origin, name));
        const parse = {
          "ripe-atlas": readAtlas,
          "sensor-community": readSensorCommunity,
          "wspr-archive": readWsprArchive,
        }[record["kind"]];
        return parse(archive, reports, cutoffAt, find);
      }
      default:
        throw new Error("Unsupported archive kind.");
    }
  });
}

const [output, isoCutoff, manifest, mode] = process.argv.slice(2);
const cutoffAt = epoch(isoCutoff);
if (
  output === undefined ||
  cutoffAt === null ||
  !isoCutoff?.endsWith("Z") ||
  (mode !== undefined && mode !== "--keep-cutoff")
)
  throw new Error(
    "Usage: node scripts/live/territory/ingest.ts OUTPUT YYYY-MM-DDTHH:mm:ssZ [MANIFEST.json] [--keep-cutoff]",
  );
const watchList = readWatchList(readFile(new URL("../zones.json", import.meta.url)));
if (!watchList.ok) throw new Error(watchList.error);

const latest =
  manifest === undefined ? [] : readManifest(manifest, output, watchList.value, cutoffAt);
const index = writeTerritory(output, (history, previousCutoff) => {
  const entries = mergeHistory([...history, ...latest]);
  const publication = mode === "--keep-cutoff" ? Math.max(cutoffAt, previousCutoff ?? 0) : cutoffAt;
  return { entries, ...makeTerritory(entries, watchList.value, publication) };
});
const ready = index.countries.filter(({ nodeCount }) => nodeCount > 0).length;
const publishedAt = new Date(index.cutoffAt * 1000).toISOString().replace(".000Z", "Z");
process.stdout.write(
  `${ready}/${index.countries.length} countries with observations at ${publishedAt}\n`,
);
