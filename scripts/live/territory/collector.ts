import { countryLookup } from "../country-lookup.ts";
import { SENSOR_DAY_URL } from "../sources-devices.ts";
import { readPublicProbeEvents } from "./atlas-probes.ts";
import { readBoxPoints } from "./civil-sensors.ts";
import { probeIds, sensorIds } from "./probe-key.ts";
import { readAtlas } from "./archive.ts";
import { makeTerritory, mergeHistory } from "./dataset.ts";
import { publicAtlasRows, readSensorSnapshot } from "./live-inputs.ts";
import { rows, type Entry, type Row } from "./model.ts";
import { readBoxes, readMetar, readWsprLocators } from "./recent.ts";
import { writeTerritory } from "./storage.ts";

export function localTerritoryCollector(output: string, countries: string[], cutoffAt: number) {
  const find = countryLookup(countries);
  const observations: Entry[] = [];
  const probes: Row[] = [];
  let atlas: Row[] = [];
  let sensorPseudonyms: ReturnType<typeof sensorIds> | undefined;
  const identifySensor = () => (sensorPseudonyms ??= sensorIds(output));

  function receive(location: string, body: unknown) {
    const url = new URL(location);
    if (url.protocol !== "https:") return;
    if (url.origin === "https://aviationweather.gov" && url.pathname === "/api/data/metar") {
      observations.push(...readMetar(body, cutoffAt));
    } else if (url.origin === "https://api.opensensemap.org" && url.pathname === "/boxes") {
      observations.push(...readBoxes(body, cutoffAt, find));
      observations.push(...readBoxPoints(body, cutoffAt, find, identifySensor()));
    } else if (url.origin === "https://db1.wspr.live" && url.pathname === "/") {
      observations.push(...readWsprLocators(body, cutoffAt, find));
    } else if (url.href === SENSOR_DAY_URL) {
      observations.push(...readSensorSnapshot(body, cutoffAt, find, identifySensor()));
    } else if (url.origin === "https://atlas.ripe.net") {
      if (url.pathname === "/api/v2/probes/") probes.push(...publicAtlasRows(body));
      if (url.pathname === "/api/v2/measurements/7000/results/") atlas = rows(body);
    }
  }

  return {
    receive,
    save() {
      const entries = [...observations, ...readAtlas({ objects: probes }, atlas, cutoffAt, find)];
      if (probes.length > 0 && atlas.length > 0)
        entries.push(
          ...readPublicProbeEvents(probes, atlas, cutoffAt, new Set(countries), probeIds(output)),
        );
      if (entries.length === 0) return null;
      return writeTerritory(output, (history) => {
        const merged = mergeHistory([...history, ...entries]);
        return { entries: merged, ...makeTerritory(merged, countries, cutoffAt) };
      });
    },
  };
}
