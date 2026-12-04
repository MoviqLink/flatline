import type { ReplayBundle } from "@flatline/catalog-types";
import { common } from "../src/i18n/common.es.ts";
import { history } from "../src/i18n/history.es.ts";
import type { ReplayPower } from "../src/theatre/power-data.ts";
import type { Coordinate, Project } from "./replay-console-map.ts";

type Count = readonly [expected: number, silent: number];
type Cell = {
  zone: string | null;
  lon: number;
  lat: number;
  x: number;
  y: number;
  readings: (number | null)[];
};

const PRIORITY = ["ripe-atlas-probes", "citizen-sensors", "radio"];
const en = new Intl.DisplayNames("en", { type: "region" });
const es = new Intl.DisplayNames("es", { type: "region" });
const FAMILY_LABELS: Readonly<Record<string, keyof typeof common>> = {
  "ripe-atlas-probes": "Internet probes",
  "citizen-sensors": "Air sensors",
  radio: "Radio receivers",
};
const titles: Readonly<Record<string, string>> = history;
const regionName = (locale: Intl.DisplayNames, zone: string): string =>
  /^[A-Z]{2}$/.test(zone) ? (locale.of(zone) ?? zone) : zone;

export function replayPositions(bundle: ReplayBundle): Coordinate[] {
  return Object.values(bundle.beaconCells).flatMap((cells) =>
    cells.map(({ lon, lat }) => [lon, lat] as const),
  );
}

export function consoleData(
  bundle: ReplayBundle,
  power: ReplayPower,
  project: Project,
  bundlePath: string | null = null,
) {
  const countIds = Object.values(bundle.familyCounts).flatMap((rows) => Object.keys(rows));
  const cellIds = Object.values(bundle.beaconCells).flatMap((cells) =>
    cells.map(({ family }) => family),
  );
  const allIds = new Set([...countIds, ...cellIds]);
  const ids = [...new Set([...PRIORITY.filter((id) => allIds.has(id)), ...allIds])];
  const families = ids.map((id) => {
    const cells = new Map<string, Cell>();
    const totals = bundle.bins.map((bin, index): Count | null => {
      for (const cell of bundle.beaconCells[String(bin)] ?? []) {
        if (cell.family !== id) continue;
        const { zone, lat, lon, cellId, count } = cell;
        if (zone !== null && !bundle.zones.includes(zone)) continue;
        const [x, y] = project([lon, lat]);
        if (x < -55 || x > 815 || y < -45 || y > 525) continue;
        const key = [zone, cellId, lat, lon].join("/");
        let entry = cells.get(key);
        if (!entry) {
          entry = {
            zone,
            lat,
            lon,
            x,
            y,
            readings: Array<number | null>(bundle.bins.length).fill(null),
          };
          cells.set(key, entry);
        }
        entry.readings[index] = count;
      }
      const tally = bundle.familyCounts[String(bin)]?.[id];
      return tally?.expected != null && tally.silent != null
        ? [tally.expected.value, tally.silent.value]
        : null;
    });
    const label = FAMILY_LABELS[id];
    return {
      id,
      name: { en: label ?? id, es: label ? common[label] : id },
      totals,
      cells: [...cells.values()],
    };
  });

  const text = bundle.verifiedAccount.verifiedOnsetUtc ?? bundle.verifiedAccount.assumedOnsetUtc;
  const onset = Date.parse(text) / 1000;
  const simulated = bundle.kind === "simulation";
  const variant = simulated
    ? "simulation"
    : bundle.verifiedAccount.verifiedOnsetUtc
      ? "reported"
      : "estimated";
  const title =
    bundle.id === "iberia"
      ? { en: "Iberian blackout", es: "Apagón ibérico" }
      : { en: bundle.name, es: titles[bundle.name] ?? bundle.name };
  const names = Object.fromEntries(
    bundle.zones.map((zone) => [zone, { en: regionName(en, zone), es: regionName(es, zone) }]),
  );
  const levels = Object.fromEntries(
    bundle.zones.map((zone) => [
      zone,
      bundle.bins.map((bin) => bundle.results[zone]?.[String(bin)]?.level ?? "no_reading"),
    ]),
  );
  const href = bundle.verifiedAccount.sourceUrl;
  return {
    id: bundle.id,
    bins: bundle.bins,
    names,
    levels,
    zones: bundle.zones,
    title,
    simulated,
    onset: Number.isFinite(onset) ? onset : null,
    when: variant,
    attributionPath: !simulated && href?.startsWith("https://") ? bundlePath : null,
    families,
    power: Object.fromEntries(bundle.zones.map((zone) => [zone, power[zone] ?? []])),
  };
}

export function scriptJson(data: unknown): string {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}
