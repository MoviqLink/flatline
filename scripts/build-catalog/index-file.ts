// The catalogue index. `generatedAt` is not the wall clock: it is the end of the latest bin over
// the recorded bundles of the run, so the same inputs give the same bytes.
import type { CatalogEntry, CatalogIndex, ReplayBundle } from "@flatline/catalog-types";
import { ENGINE_BIN_SECONDS } from "./types.ts";

export const SCRIPT = "scripts/build-catalog/main.ts (npm run build:catalog)";

const iso = (t: number): string => new Date(t * 1000).toISOString().replace(".000Z", "Z");

/** Hours from the assumed onset to the end of the last Engine_Bin of the recording. */
export function hoursAfterOnset(b: ReplayBundle, onsetUtc: number, engineBins: number): number {
  const end = (b.bins[0] as number) + engineBins * ENGINE_BIN_SECONDS;
  return Math.round(((end - onsetUtc) / 3600) * 100) / 100;
}

export function entryOf(b: ReplayBundle, affected: readonly string[], hours: number): CatalogEntry {
  const zones = [...affected];
  return {
    id: b.id,
    name: b.name,
    kind: b.kind,
    zones,
    zoneTimeZones: Object.fromEntries(zones.map((z) => [z, b.zoneTimeZones[z] as string])),
    bundlePath: `${b.id}.json`,
    assumedOnsetUtc: b.verifiedAccount.assumedOnsetUtc,
    verifiedOnsetUtc: b.verifiedAccount.verifiedOnsetUtc,
    timeZone: b.timeZone,
    verdict: b.verifiedAccount.verdict,
    missingWitnesses: b.missingWitnesses,
    hoursAfterOnset: hours,
  };
}

export function indexOf(
  bundles: readonly ReplayBundle[],
  entries: readonly CatalogEntry[],
  inputs: readonly string[],
): CatalogIndex {
  // Recorded bundles only, so that the time of the index is never a simulated time.
  const recorded = bundles.filter((b) => b.kind === "recorded");
  const ends = (recorded.length > 0 ? recorded : bundles).map(
    (b) => (b.bins[b.bins.length - 1] as number) + ENGINE_BIN_SECONDS,
  );
  return {
    generatedBy: { script: SCRIPT, inputs: [...inputs], generatedAt: iso(Math.max(0, ...ends)) },
    events: [...entries],
  };
}
