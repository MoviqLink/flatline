// One WitnessSeries per zone and Family with an engine dark share. The points are the engine
// Family dark share mean. No raw series is carried (rawPoints null), so a witness whose payloads may
// not be stored contributes only what the engine computed; the series links to the owner.
import type { WitnessSeries } from "@flatline/catalog-types";
import type { ZoneInput } from "./types.ts";
import type { ZoneRun } from "./steps.ts";

export function seriesOf(
  z: ZoneInput,
  run: ZoneRun,
  kept: readonly number[],
  bins: readonly number[],
  ownerUrls: Readonly<Record<string, string>>,
): WitnessSeries[] {
  const out: WitnessSeries[] = [];
  const last = bins[bins.length - 1] as number;
  for (const d of z.descriptors) {
    const has = kept.some((i) => run.results[i]?.familyDarkShares[d.family] !== undefined);
    if (!has || d.sourceIds.length === 0) continue;
    out.push({
      family: d.family,
      unit: "share",
      points: kept.map((i, j) => ({
        t: bins[j] as number,
        value: run.results[i]?.familyDarkShares[d.family]?.mean.value ?? null,
      })),
      rawPoints: null,
      sourceId: [...d.sourceIds],
      observedAt: last,
      retrievedAt: last,
      certainty: "inferred",
      creditLine: d.creditLine,
      ownerUrl: ownerUrls[d.sourceIds[0] as string] ?? "",
    });
  }
  return out;
}
