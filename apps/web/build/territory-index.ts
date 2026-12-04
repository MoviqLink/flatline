import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

interface Snapshot {
  readonly countryCode: string;
  readonly schemaVersion: number;
  readonly cutoffAt: number;
  readonly nodes: readonly { readonly locationPrecision: string }[];
}

export function writeTerritoryIndex(siteDir: string): void {
  const root = join(siteDir, "territory/v1");
  const directory = join(root, "countries");
  const output = join(root, "index.json");
  if (!existsSync(directory) || existsSync(output)) return;

  let cutoffAt = 0;
  const countries = readdirSync(directory)
    .filter((name) => /^[A-Z]{2}\.json$/.test(name))
    .sort()
    .map((name) => {
      const countryCode = name.slice(0, 2);
      const snapshot: Snapshot = JSON.parse(readFileSync(join(directory, name), "utf8"));
      if (
        snapshot.schemaVersion !== 1 ||
        snapshot.countryCode !== countryCode ||
        !Number.isSafeInteger(snapshot.cutoffAt) ||
        snapshot.cutoffAt <= 0 ||
        !Array.isArray(snapshot.nodes)
      )
        throw new Error(`Invalid territory snapshot ${name}`);
      cutoffAt = Math.max(cutoffAt, snapshot.cutoffAt);

      const summary = { countryCode, probeCount: 0, stationCount: 0, sensorCount: 0 };
      for (const { locationPrecision } of snapshot.nodes) {
        if (locationPrecision === "published-probe") summary.probeCount++;
        if (locationPrecision === "published-station") summary.stationCount++;
        if (locationPrecision === "published-sensor") summary.sensorCount++;
      }
      return summary;
    });

  if (countries.length > 0) {
    writeFileSync(output, JSON.stringify({ schemaVersion: 1, cutoffAt, countries }) + "\n");
  }
}
