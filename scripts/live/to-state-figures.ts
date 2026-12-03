// The three inferred figures of a zone in the state file. Pure.
// With no dark-share family the engine gives them an empty `sourceId`, which a file may not hold:
// there is no dark share to publish, and the probability is credited to the families that were used.
import type { StateZone } from "@flatline/catalog-types";
import type { ZoneResult, ZoneWitness } from "@flatline/engine";

export interface ZoneFigures {
  readonly probability: StateZone["probability"];
  readonly darkShare: StateZone["darkShare"];
  readonly darkShareInterval: StateZone["darkShareInterval"];
}

export function figuresOf(r: ZoneResult, descriptors: readonly ZoneWitness[]): ZoneFigures {
  if (r.fusedDarkShare.sourceId.length > 0) {
    return {
      probability: r.pOutage,
      darkShare: r.fusedDarkShare,
      darkShareInterval: {
        lower: r.fusedDarkShareInterval.lower,
        upper: r.fusedDarkShareInterval.upper,
      },
    };
  }
  const used = new Set<string>(r.witnesses.used);
  const sourceId = [
    ...new Set(descriptors.filter((d) => used.has(d.family)).flatMap((d) => d.sourceIds)),
  ].sort();
  return {
    probability: sourceId.length > 0 ? { ...r.pOutage, sourceId } : null,
    darkShare: null,
    darkShareInterval: null,
  };
}
