/**
 * Step 13 of one update, the part that does not depend on the caller's retrieval time: the plain
 * numbers and lists that `assembleZoneResult` turns into Facts. Pure.
 */
import { attributionView } from "../attribution/sprt.js";
import type { AttributionState } from "../attribution/sprt.js";
import { attributionCalibration, routesStatus } from "../attribution/weights.js";
import { BIN_SECONDS } from "../baseline/slot.js";
import type { EpisodeStep } from "../levels/episode.js";
import type { OnsetStatistic } from "../onset/cusum.js";
import type { DetectorSettings } from "../types/settings.js";
import type { AttributionCounts, Bin } from "../types/witness.js";
import type { BaselineKind } from "../types/zone-result.js";
import type { FamilyId } from "../types/zone.js";
import { inStatistics } from "./family-bin.js";
import type { FamilyBin } from "./family-bin.js";
import type { DarkShares } from "./shares.js";
import type { BinView } from "./types.js";

const FULL_RANGE = { lower: 0, upper: 1, intervalWidened: false, fullRangeNoBetaFit: true };

export interface ViewInput {
  readonly bin: Bin;
  readonly fams: readonly FamilyBin[];
  readonly onset: OnsetStatistic;
  readonly pOutage: number;
  readonly episode: EpisodeStep;
  readonly attribution: AttributionState;
  readonly shares: DarkShares;
  readonly counts: AttributionCounts;
  readonly routesRatio: number | null;
  readonly settings: DetectorSettings;
}

const isUsed = (f: FamilyBin): boolean =>
  (f.desc.detects || f.desc.feedsAttribution) &&
  inStatistics(f) &&
  (f.desc.type !== "routes" || f.ratio !== null);

/** The family ids of `fams` that pass `test`, in family order. */
const ids = (fams: readonly FamilyBin[], test: (f: FamilyBin) => boolean): FamilyId[] =>
  fams.filter(test).map((f) => f.desc.family);

export function buildView(v: ViewInput): BinView {
  const { fams, settings: s, shares } = v;
  const fresh = (f: FamilyBin): boolean => f.status === "fresh";
  const used = fams.filter(isUsed);
  const baselines: Record<FamilyId, { kind: BaselineKind; weeks: number }> = {};
  for (const f of fams) if (f.baselineInfo !== null) baselines[f.desc.family] = f.baselineInfo;
  const fusedFamilies = Object.keys(shares.estimates).sort();
  const sources = new Map(fams.map((f) => [f.desc.family, f.desc.sourceIds]));
  const family: BinView["families"] = Object.fromEntries(
    fusedFamilies.map((id) => {
      const est = shares.estimates[id];
      return [
        id,
        {
          mean: est?.mean ?? 0,
          interval: est?.interval ?? FULL_RANGE,
          sourceIds: sources.get(id) ?? [],
        },
      ];
    }),
  );
  const fused = shares.fused;
  const open = v.episode.state.open;
  const openedAt = v.episode.state.openedAt;
  const attr = attributionView(v.attribution, s, attributionCalibration(v.counts));
  const hot = v.onset.zone >= s.onsetThreshold;
  return {
    pOutage: v.pOutage,
    zoneStatistic: v.onset.zone,
    blockStatistics: v.onset.blocks,
    episode: { open, openedAt, recovering: v.episode.recovering },
    attribution: {
      kind: attr.kind,
      statistic: attr.statistic,
      lowerThreshold: attr.lowerThreshold,
      upperThreshold: attr.upperThreshold,
      decidedAt: attr.decidedAt,
      attributionCalibration: attr.attributionCalibration,
    },
    fusedDarkShare: fused?.mean ?? 0,
    fusedInterval: fused?.interval ?? FULL_RANGE,
    fusedSourceIds: [...new Set(fusedFamilies.flatMap((id) => sources.get(id) ?? []))].sort(),
    families: family,
    disagreements: fused?.disagreements ?? [],
    durationHours:
      (open && openedAt !== null ? v.bin + BIN_SECONDS - openedAt : BIN_SECONDS) / 3600,
    baselines,
    witnesses: {
      used: used.map((f) => f.desc.family),
      stale: ids(fams, (f) => f.status === "stale"),
      unreachable: ids(fams, (f) => f.status === "unreachable"),
      noBaseline: ids(fams, (f) => fresh(f) && f.baselineStatus === "no_baseline"),
      baselineTooShort: ids(fams, (f) => fresh(f) && f.baselineStatus === "baseline_too_short"),
      noSpread: ids(fams, (f) => fresh(f) && f.baselineStatus === "no_spread"),
      routesStatus: routesStatus(v.routesRatio, s.routesIntactThreshold),
    },
    creditLines: [...new Set(used.map((f) => f.desc.creditLine))].sort(),
    supportingFamilies: hot
      ? ids(fams, (f) => f.desc.detects && inStatistics(f) && f.state.cusum > 0)
      : [],
  };
}
