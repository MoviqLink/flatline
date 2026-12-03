// A Lookup for the radio desk, from a bundle: the live reading at its last bin, or a replay at the
// bin of highest level of each zone. Pure. The gateway's parser reads it like any other lookup.
import type { Lookup } from "@flatline/compact";
import type { ReplayBundle, ZoneResult } from "@flatline/catalog-types";

const RANK: Readonly<Record<string, number>> = { none: 0, watch: 1, confirmed: 2 };

/** The result of the bin of highest level of a zone; the later bin wins a tie on probability. */
export function peakResult(bundle: ReplayBundle, zone: string): ZoneResult | null {
  let best: ZoneResult | null = null;
  for (const bin of bundle.bins) {
    const r = bundle.results[zone]?.[String(bin)];
    if (r === undefined) continue;
    const better =
      best === null ||
      (RANK[r.level] ?? 0) > (RANK[best.level] ?? 0) ||
      ((RANK[r.level] ?? 0) === (RANK[best.level] ?? 0) && r.pOutage.value >= best.pOutage.value);
    if (better) best = r;
  }
  return best;
}

export function lastResult(bundle: ReplayBundle, zone: string): ZoneResult | null {
  for (let i = bundle.bins.length - 1; i >= 0; i -= 1) {
    const r = bundle.results[zone]?.[String(bundle.bins[i])];
    if (r !== undefined) return r;
  }
  return null;
}

export function lookupFromBundle(bundle: ReplayBundle, at: "last" | "peak"): Lookup {
  const pick = at === "last" ? lastResult : peakResult;
  const origin = bundle.kind === "live" ? "live" : bundle.kind;
  return {
    resultFor: (zone) => {
      const result = bundle.zones.includes(zone) ? pick(bundle, zone) : null;
      return result === null ? null : { result, origin };
    },
    openZones: () => bundle.zones.filter((z) => pick(bundle, z)?.episode.open === true),
    creditLinesFor: (zone) => (bundle.zones.includes(zone) ? bundle.creditLines : []),
  };
}
