import { existsSync } from "node:fs";
import { join } from "node:path";
import type { RegistryEntry } from "./registry-view.ts";
import { WITNESS_REGISTRY } from "./registry-view.ts";
import type { WeekOffset } from "./week.ts";
import { weekSuffix } from "./week.ts";
import type { OutageEvent } from "./events.ts";

export type WitnessId = RegistryEntry["id"];

/** Witnesses that only have fixtures for the event Window itself (no earlier weeks). */
const SAME_WINDOW_ONLY: ReadonlySet<WitnessId> = new Set([
  "ripestat",
  "sensor-community",
  "wspr",
  "energy-charts",
  "ree",
  "rte",
  "elexon",
]);

/** Red Eléctrica publishes mainland Spain only. */
const REE_ZONE = "ES";

function fixtureDir(repoRoot: string, witnessId: WitnessId, eventId: string): string {
  return join(repoRoot, "fixtures", witnessId, eventId);
}

/**
 * Absolute paths of every file a `window` call needs for this witness, event, zone and week,
 * following the table in `fixtures/README.md`. Returns an empty list when the combination has
 * no fixture shape (for example an earlier week of a witness that only has the event Window).
 */
export function fixturePaths(
  repoRoot: string,
  witnessId: WitnessId,
  eventId: string,
  zone: string,
  weekOffset: WeekOffset = 0,
): string[] {
  if (weekOffset !== 0 && SAME_WINDOW_ONLY.has(witnessId)) return [];
  const dir = fixtureDir(repoRoot, witnessId, eventId);
  const suffix = weekSuffix(weekOffset);
  switch (witnessId) {
    case "ripe-atlas":
      return [join(dir, `connections${suffix}.json.gz`), join(dir, `probes${suffix}.json.gz`)];
    case "ioda":
      return [join(dir, `${zone}${suffix}.json`)];
    case "ripestat":
      return [join(dir, `${zone}.json`)];
    case "sensor-community":
      return [join(dir, "sensors.json.gz"), join(dir, "reports.json.gz")];
    case "wspr":
      return [join(dir, "receivers.json.gz"), join(dir, "reports.json.gz")];
    case "energy-charts":
      return [join(dir, `public_power.${zone.toLowerCase()}.json`), join(dir, "frequency.json")];
    case "ree":
      return zone === REE_ZONE ? [join(dir, "demand.json")] : [];
    case "rte":
    case "elexon":
      // Read by the live reading only: no recorded Window holds a file of these two.
      return [];
  }
}

/** True when every file of the fixture shape exists on this machine. */
export function fixturesPresent(
  repoRoot: string,
  witnessId: WitnessId,
  eventId: string,
  zone: string,
  weekOffset: WeekOffset = 0,
): boolean {
  const paths = fixturePaths(repoRoot, witnessId, eventId, zone, weekOffset);
  return paths.length > 0 && paths.every((p) => existsSync(p));
}

/** Witness ids of the registry that have fixtures for this event and zone (event Window). */
export function witnessesWithFixtures(
  repoRoot: string,
  eventId: string,
  zone: string,
): WitnessId[] {
  return WITNESS_REGISTRY.filter((w) => fixturesPresent(repoRoot, w.id, eventId, zone)).map(
    (w) => w.id,
  );
}

/** Zones of the event (its countries) that have fixtures for at least one witness. */
export function zonesWithFixtures(repoRoot: string, event: OutageEvent): string[] {
  return event.countries.filter(
    (zone) => witnessesWithFixtures(repoRoot, event.id, zone).length > 0,
  );
}

/**
 * Whether the fixtures of a witness are on this machine for at least one zone of one event.
 * Used by `list_witnesses` for the non-storable witnesses (`ioda`, `ripestat`).
 */
export function witnessFixtureState(
  repoRoot: string,
  witnessId: WitnessId,
  events: readonly OutageEvent[],
): "present" | "absent" {
  const any = events.some((event) =>
    event.countries.some((zone) => fixturesPresent(repoRoot, witnessId, event.id, zone)),
  );
  return any ? "present" : "absent";
}
