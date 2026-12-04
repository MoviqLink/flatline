// Ships only the readings used in the replay desks: observations from local fixtures and
// the seeded scenario's own synthetic demand. It never uses the live feed.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CatalogEntry, CatalogIndex, ReplayBundle } from "@flatline/catalog-types";
import { firstDark } from "../../../scripts/build-catalog/simulate-devices.ts";
import { simulate } from "../../../scripts/build-catalog/simulate.ts";
import type { Scenario } from "../../../scripts/build-catalog/scenario-types.ts";
import { isGeneration } from "../../../scripts/live/to-state-generation.ts";
import type { PowerSample, PowerSeries, ReplayPower } from "../src/theatre/power-data.js";

const SOURCES = {
  energy: "fixtures/energy-charts",
  ree: "fixtures/ree/iberia/demand.json",
  scenario: "scripts/build-catalog/scenario/scenario.json",
};
const read = <T>(root: string, relative: string): T =>
  JSON.parse(readFileSync(join(root, relative), "utf8")) as T;

interface EnergyCharts {
  readonly unix_seconds: readonly number[];
  readonly production_types: readonly {
    readonly name: string;
    readonly data: readonly (number | null)[];
  }[];
}

interface Ree {
  readonly lastUpdate: string;
  readonly values: readonly { readonly timestamp: number; readonly real: number | null }[];
}

function energyOf(body: EnergyCharts, from: number, until: number): PowerSeries[] {
  const times = body.unix_seconds;
  const cadence = (times[1] ?? 0) - (times[0] ?? 0);
  if (!(cadence > 0)) return [];
  const load = body.production_types.find((s) => s.name === "Load");
  const generators = body.production_types.filter(
    (s) => isGeneration(s.name) && s.data.some((value) => value !== null),
  );
  const points = (value: (i: number) => number | null): PowerSample[] =>
    times.flatMap((t, i) => (t >= from - cadence && t <= until ? [[t, value(i)]] : []));
  return [
    {
      metric: "demand",
      source: "energy-charts",
      cadence,
      points: points((i) => load?.data[i] ?? null),
    },
    {
      metric: "generation",
      source: "energy-charts",
      cadence,
      points: points((i) => {
        const readings = generators.map((s) => s.data[i] ?? null);
        return readings.length > 0 && readings.every((v) => v !== null)
          ? readings.reduce((sum, mw) => sum + Math.max(0, mw), 0)
          : null;
      }),
    },
  ];
}

const energyZones: Readonly<Record<string, readonly string[]>> = {
  iberia: ["ES", "PT"],
  balcanes: ["BA", "HR", "ME"],
  chequia: ["CZ"],
};

function recordedPower(root: string, entry: CatalogEntry, bins: readonly number[]): ReplayPower {
  const from = bins[0] ?? 0;
  const until = bins.at(-1) ?? from;
  return Object.fromEntries(
    (energyZones[entry.id] ?? []).map((zone) => {
      const body = read<EnergyCharts>(
        root,
        `${SOURCES.energy}/${entry.id}/public_power.${zone.toLowerCase()}.json`,
      );
      const rows = energyOf(body, from, until);
      if (entry.id !== "iberia" || zone !== "ES") return [zone, rows];
      const ree = read<Ree>(root, SOURCES.ree);
      return [
        zone,
        [
          ...rows.filter((row) => row.metric !== "demand"),
          {
            metric: "demand",
            source: "ree",
            updatedAt: ree.lastUpdate,
            cadence: 300,
            points: ree.values.flatMap(({ timestamp, real }) =>
              timestamp >= from - 300 && timestamp <= until ? [[timestamp, real]] : [],
            ),
          },
        ],
      ];
    }),
  );
}

function simulatedPower(root: string, entry: CatalogEntry, bins: readonly number[]): ReplayPower {
  const scenario = read<Scenario>(root, SOURCES.scenario);
  if (scenario.id !== entry.id || firstDark(scenario) !== Date.parse(entry.assumedOnsetUtc) / 1000)
    return {};
  // Probe populations are irrelevant to the grid observations, which have their own seeded stream.
  const scene = simulate(scenario, {});
  if (!scene.ok) throw new Error(scene.error);
  const kept = new Set(bins);
  return Object.fromEntries(
    scene.value.zones.map((zone) => [
      zone.zone,
      [
        {
          metric: "demand",
          source: "simulation",
          cadence: 300,
          points: zone.observations.flatMap((items) =>
            items.flatMap((o) =>
              o.kind === "level" && o.family === "grid" && kept.has(o.bin)
                ? [[o.bin, o.value]]
                : [],
            ),
          ),
        },
      ],
    ]),
  );
}

export function replayPowerFiles(root: string): Map<string, string> {
  const index = read<CatalogIndex>(root, "catalog/index.json");
  const files = new Map<string, string>();
  for (const entry of index.events) {
    const relative = `catalog/${entry.bundlePath}`;
    const hasPower = energyZones[entry.id] !== undefined || entry.id === "simulation-europe";
    const bins = hasPower ? read<ReplayBundle>(root, relative).bins : [];
    const zones = !hasPower
      ? {}
      : entry.kind === "simulation"
        ? simulatedPower(root, entry, bins)
        : recordedPower(root, entry, bins);
    files.set(
      `replay-power/${entry.id}.json`,
      JSON.stringify({
        generatedBy: {
          script: "apps/web/build/replay-power.ts",
          inputs: [
            relative,
            ...(entry.kind === "simulation"
              ? [SOURCES.scenario, "scripts/build-catalog/simulate.ts"]
              : [
                  `${SOURCES.energy}/${entry.id}/`,
                  ...(entry.id === "iberia" ? [SOURCES.ree] : []),
                ]),
          ],
        },
        eventId: entry.id,
        zones,
      }),
    );
  }
  return files;
}
