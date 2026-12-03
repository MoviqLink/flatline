// The observations of a recorded event, read through the loaders of `npm run validate`
// (loadWindow, zoneWindow): the same engine input the scoreboard run uses. A witness with no
// fixture gives nothing and is named in `missingWitnesses`; nothing is invented to fill the gap.
import { WITNESS_REGISTRY, creditLineFor, parseDemand } from "@flatline/adapters";
import type { ZoneWitness } from "@flatline/engine";
import { WINDOW_BINS, windowStart } from "../validate/detector-bins.ts";
import { loadWindow } from "../validate/detector-sources.ts";
import { zoneWindow } from "../validate/detector-window.ts";
import type { EventFixtures, FixtureFs } from "../validate/fixture-discovery.ts";
import { devicePositions } from "./positions.ts";
import type { DevicePosition, ZoneInput } from "./types.ts";

export interface RecordedWindow {
  readonly start: number;
  readonly binCount: number;
  readonly zones: readonly ZoneInput[];
  readonly devices: readonly DevicePosition[];
  readonly creditLines: readonly string[];
  readonly missingWitnesses: readonly string[];
  /** Fixture files that were absent or unreadable, by path. */
  readonly absentFiles: readonly string[];
}

/** The REE credit line with the date of last update of the fixture, or null without one. */
function reeCredit(fs: FixtureFs, ev: EventFixtures): string | null {
  const f = ev.grid.demand;
  const entry = WITNESS_REGISTRY.find((e) => e.id === "ree");
  if (f === null || !f.present || entry === undefined) return null;
  const d = parseDemand(fs.readJson(f.path), "ES");
  return d.ok ? creditLineFor(entry, d.witness) : null;
}

function withCredit(ds: readonly ZoneWitness[], ree: string | null): ZoneWitness[] {
  const placeholder = WITNESS_REGISTRY.find((e) => e.id === "ree")?.creditLine ?? "";
  if (ree === null) return [...ds];
  return ds.map((d) => ({ ...d, creditLine: d.creditLine.split(placeholder).join(ree) }));
}

export function loadRecorded(fs: FixtureFs, ev: EventFixtures, onset: number): RecordedWindow {
  const start = windowStart(onset, 0);
  const sources = loadWindow(fs, ev, 0);
  const ree = reeCredit(fs, ev);
  const zones: ZoneInput[] = [];
  const used = new Set<string>();
  for (const zone of [...ev.countries].sort()) {
    const w = zoneWindow(zone, start, sources.data(zone), { withoutIodaRipestat: false });
    if (w === null) {
      const empty = Array.from({ length: WINDOW_BINS }, () => []);
      zones.push({ zone, descriptors: [], observations: empty, reports: empty });
      continue;
    }
    w.sources.forEach((s) => used.add(s));
    const descriptors = withCredit(w.descriptors, ree);
    zones.push({ zone, descriptors, observations: w.observations, reports: w.reports });
  }
  const credits = new Set<string>();
  for (const z of zones) {
    for (const d of z.descriptors) d.creditLine.split("; ").forEach((c) => credits.add(c));
  }
  const devices = devicePositions(fs, ev, new Set(ev.countries));
  return {
    start,
    binCount: WINDOW_BINS,
    zones,
    devices: devices.filter((d) =>
      zones.some((z) => z.descriptors.some((x) => x.family === d.family)),
    ),
    creditLines: [...credits].sort(),
    missingWitnesses: WITNESS_REGISTRY.map((e) => e.id)
      .filter((id) => !used.has(id))
      .sort(),
    absentFiles: [...sources.missing],
  };
}
