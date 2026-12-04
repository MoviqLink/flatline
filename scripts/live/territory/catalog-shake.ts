import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { countryLookup } from "../country-lookup.ts";
import { readWatchList } from "../watch-list.ts";
import { inRange } from "./model.ts";
import { sensorIds } from "./probe-key.ts";
import { privateRoot } from "./storage.ts";

const round = (point: number): number => Math.round(point * 4) / 4;
const deploymentDate = (text: string | undefined) =>
  text && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z?$/.test(text) ? text : null;

const [output, path] = process.argv.slice(2);
if (!output || !path)
  throw new Error("Usage: node scripts/live/territory/catalog-shake.ts OUTPUT FDSN-STATIONS.txt");
const watch = readWatchList(
  JSON.parse(readFileSync(new URL("../zones.json", import.meta.url), "utf8")) as unknown,
);
if (!watch.ok) throw new Error(watch.error);
const find = countryLookup(watch.value);
const root = privateRoot(output);
const identify = sensorIds(output);
const [columnNames, ...records] = readFileSync(path, "utf8").split(/\r?\n/);
if (columnNames !== "#Network|Station|Latitude|Longitude|Elevation|SiteName|StartTime|EndTime")
  throw new Error("Unexpected FDSN station text columns.");

const stations = new Map<
  string,
  {
    id: string;
    countryCode: string;
    latitude: number;
    longitude: number;
    deploymentFrom: string;
    deploymentUntil: string | null;
  }
>();
const ambiguous = new Set<string>();
for (const line of records) {
  const [network, code, y, x, , , start, end] = line.split("|");
  if (network !== "AM" || !code || !y || !x) continue;
  const lat = Number(y);
  const lon = Number(x);
  const from = deploymentDate(start);
  if (!inRange(lat, 90) || !inRange(lon, 180) || !from) continue;
  const countryCode = find([lon, lat]);
  if (!countryCode) continue;
  const until = deploymentDate(end);
  const id = identify("raspberry-shake", `${network}:${code}`);
  const previous = stations.get(id);
  if (previous && previous.countryCode !== countryCode) ambiguous.add(id);
  if (previous && previous.deploymentFrom >= from) continue;
  stations.set(id, {
    id,
    countryCode,
    latitude: round(lat),
    longitude: round(lon),
    deploymentFrom: from,
    deploymentUntil: until,
  });
}
const inventory = [...stations.values()].filter(({ id }) => !ambiguous.has(id));
inventory.sort((a, b) => a.countryCode.localeCompare(b.countryCode) || a.id.localeCompare(b.id));
const catalogue = {
  schemaVersion: 1,
  kind: "station-catalogue",
  source: "Raspberry Shake FDSN (network AM, DOI 10.7914/SN/AM)",
  coordinateStepDegrees: 0.25,
  countries: watch.value.map((countryCode) => ({
    countryCode,
    stations: inventory.filter((station) => station.countryCode === countryCode),
  })),
};
const temporary = mkdtempSync(join(root, ".catalogue-"));
const name = "raspberry-shake-catalogue.json";
try {
  const staged = join(temporary, name);
  writeFileSync(staged, JSON.stringify(catalogue) + "\n", { mode: 0o600 });
  renameSync(staged, join(root, name));
} finally {
  rmSync(temporary, { recursive: true });
}
const total = catalogue.countries.filter(({ stations }) => stations.length > 0).length;
process.stdout.write(
  `${inventory.length} catalogued stations in ${total}/${watch.value.length} watched countries\n`,
);
