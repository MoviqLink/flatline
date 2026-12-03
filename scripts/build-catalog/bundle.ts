// The one function the catalogue, the simulation and the live reading share: observations of a
// window in, a replay bundle out. It reads no file, no clock and no network.
import { validateReplayBundle } from "@flatline/catalog-types";
import type { FamilyCounterBin, ReplayBundle, ZoneResult } from "@flatline/catalog-types";
import { cellsAt, groupDevices } from "./cells.ts";
import { familyCountsAt } from "./counts.ts";
import { markSimulated } from "./mark.ts";
import { seriesOf } from "./series.ts";
import { runZone } from "./steps.ts";
import type { ZoneRun } from "./steps.ts";
import type { BuildInput, Built } from "./types.ts";
import { ENGINE_BIN_SECONDS } from "./types.ts";

function byBin<T>(bins: readonly number[], make: (j: number) => T): Record<string, T> {
  return Object.fromEntries(bins.map((b, j) => [String(b), make(j)]));
}

export function buildBundle(input: BuildInput): Built<ReplayBundle> {
  if (!(input.binStride >= 1) || !Number.isInteger(input.binStride)) {
    return { ok: false, error: "binStride must be a whole number of at least 1" };
  }
  const runs: ZoneRun[] = [];
  for (const z of input.zones) {
    const r = runZone(z, input);
    if (!r.ok) return r;
    runs.push(r.value);
  }
  const kept: number[] = [];
  for (let i = 0; i < input.binCount; i += input.binStride) kept.push(i);
  const bins = kept.map((i) => input.start + i * ENGINE_BIN_SECONDS);
  const pick = (list: readonly ZoneResult[]) =>
    byBin(bins, (j) => list[kept[j] as number] as ZoneResult);
  const zones = input.zones.map((z) => z.zone);
  const groups = groupDevices(input.devices);
  const raw: ReplayBundle = {
    id: input.id,
    kind: input.kind,
    name: input.name,
    ...(input.generatedAt === undefined ? {} : { generatedAt: input.generatedAt }),
    zones,
    zoneTimeZones: Object.fromEntries(zones.map((z) => [z, input.zoneTimeZones[z] as string])),
    timeZone: input.timeZone,
    bins,
    results: Object.fromEntries(runs.map((r) => [r.zone, pick(r.results)])),
    hindsight: Object.fromEntries(runs.map((r) => [r.zone, pick(r.hindsight)])),
    series: Object.fromEntries(
      input.zones.map((z, zi) => [
        z.zone,
        seriesOf(z, runs[zi] as ZoneRun, kept, bins, input.ownerUrls),
      ]),
    ),
    beaconCells: byBin(bins, (j) =>
      cellsAt(input, runs, groups, kept[j] as number, bins[j] as number),
    ),
    familyCounts: byBin(bins, (j): Record<string, FamilyCounterBin> =>
      familyCountsAt(input, runs, kept[j] as number, bins[j] as number),
    ),
    creditLines: [...input.creditLines],
    verifiedAccount: input.account,
    missingWitnesses: [...input.missingWitnesses].sort(),
  };
  const bundle = input.kind === "simulation" ? markSimulated(raw) : raw;
  // A JSON round trip drops undefined fields, so the value returned is the value written.
  const plain = JSON.parse(JSON.stringify(bundle)) as ReplayBundle;
  const v = validateReplayBundle(plain);
  return v.ok
    ? { ok: true, value: plain }
    : { ok: false, error: `${input.id}: invalid at ${v.path}` };
}
