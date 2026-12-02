/**
 * Step 13 of one update: the level, the alert, the kind, the label, the magnitude, and the
 * `ZoneResult` with every figure as a Fact (Requirements 2, 21, 22, 34).
 *
 * Probabilities and shares are `inferred`; the magnitude is `inferred` too and says
 * "uncalibrated" unless an official figure was passed. Pure.
 */
import { factBuilder } from "./facts.js";
import type { RawInterval } from "./facts.js";
import { computeLevel, kindLabel } from "./levels.js";
import type { LevelThresholdSettings } from "./levels.js";
import { magnitude } from "./magnitude.js";
import type { OfficialFigure } from "./magnitude.js";
import type { EngineResult } from "../types/errors.js";
import type { Bin } from "../types/witness.js";
import type { BaselineKind, Kind, ZoneResult } from "../types/zone-result.js";
import type { BlockId, FamilyId, Zone } from "../types/zone.js";

export interface FamilyShareInput {
  readonly mean: number;
  readonly interval: RawInterval;
  readonly sourceIds: readonly string[];
}

export interface AssembleInput {
  readonly zone: Zone;
  readonly bin: Bin;
  /** Retrieval time of the figures, an argument (Requirement 2.5). */
  readonly retrievedAt: number;
  readonly pOutage: number;
  readonly zoneStatistic: number;
  readonly blockStatistics: Readonly<Record<BlockId, number>>;
  readonly episode: ZoneResult["episode"];
  readonly attribution: ZoneResult["attribution"];
  readonly fusedDarkShare: number;
  readonly fusedInterval: RawInterval;
  /** Ids of the witnesses that fed the fused dark share, any order. */
  readonly fusedSourceIds: readonly string[];
  readonly families: Readonly<Record<FamilyId, FamilyShareInput>>;
  /** Pairs whose means differ, with the means as numbers (the Fusion's own output). */
  readonly disagreements: readonly {
    readonly families: readonly [FamilyId, FamilyId];
    readonly a: number;
    readonly b: number;
  }[];
  readonly population: number | null;
  readonly durationHours: number;
  readonly official: OfficialFigure | null;
  readonly provisional: boolean;
  readonly hindsight: boolean;
  readonly baselines: Readonly<Record<FamilyId, { kind: BaselineKind; weeks: number }>>;
  readonly witnesses: ZoneResult["witnesses"];
  readonly creditLines: readonly string[];
  readonly supportingFamilies: readonly FamilyId[];
}

/** The attribution kind in force, or null below `confirmed` (Requirement 21.7). */
function kindOf(level: ZoneResult["level"], kind: Kind): Kind | null {
  return level === "confirmed" ? kind : null;
}

/** The `ZoneResult` of one bin, or the first typed error of a Fact or of the magnitude. */
export function assembleZoneResult(
  input: AssembleInput,
  settings: LevelThresholdSettings,
): EngineResult<ZoneResult> {
  const decision = computeLevel(input, settings);
  const kind = kindOf(decision.level, input.attribution.kind);
  const b = factBuilder(input.bin, input.retrievedAt);
  const fused = input.fusedSourceIds;
  const mag = magnitude({
    population: input.population,
    share: input.fusedDarkShare,
    interval: input.fusedInterval,
    durationHours: input.durationHours,
    official: input.official,
  });
  if (!mag.ok) return mag;
  const m = mag.value;
  const magSources =
    m.status === "estimate" && m.officialSourceId !== null ? [...fused, m.officialSourceId] : fused;
  const fact = (v: number, unit: "share" | "log10 person-hours", ids: readonly string[]) =>
    b.fact(v, unit, ids, "inferred");

  const familyDarkShares: ZoneResult["familyDarkShares"] = Object.fromEntries(
    Object.keys(input.families)
      .sort()
      .map((id) => {
        const f = input.families[id]!;
        return [
          id,
          {
            mean: fact(f.mean, "share", f.sourceIds),
            interval: b.interval(f.interval, "share", f.sourceIds, "inferred"),
          },
        ];
      }),
  );
  const result: ZoneResult = {
    zone: input.zone,
    bin: input.bin,
    pOutage: b.fact(input.pOutage, "probability", fused, "inferred"),
    level: decision.level,
    alert: decision.alert,
    episode: input.episode,
    kind,
    kindLabel: kindLabel(decision.level, kind),
    fusedDarkShare: fact(input.fusedDarkShare, "share", fused),
    fusedDarkShareInterval: b.interval(input.fusedInterval, "share", fused, "inferred"),
    familyDarkShares,
    magnitude: m.status === "estimate" ? fact(m.estimate, "log10 person-hours", magSources) : null,
    magnitudeInterval:
      m.status === "estimate"
        ? b.interval(
            {
              lower: m.lower,
              upper: m.upper,
              intervalWidened: input.fusedInterval.intervalWidened,
              fullRangeNoBetaFit: input.fusedInterval.fullRangeNoBetaFit,
            },
            "log10 person-hours",
            magSources,
            "inferred",
          )
        : null,
    magnitudeCalibration: m.status === "estimate" ? m.calibration : null,
    magnitudeMissingReason: m.status === "missing" ? m.reason : null,
    attribution: input.attribution,
    provisional: input.provisional,
    hindsight: input.hindsight,
    baselines: input.baselines,
    witnesses: input.witnesses,
    note: input.witnesses.used.length === 0 ? "No witnesses here" : null,
    disagreements: input.disagreements.map((d) => ({
      families: d.families,
      a: fact(d.a, "share", input.families[d.families[0]]?.sourceIds ?? fused),
      b: fact(d.b, "share", input.families[d.families[1]]?.sourceIds ?? fused),
    })),
    creditLines: input.creditLines,
    supportingFamilies: input.supportingFamilies,
    supportingBlocks: decision.supportingBlocks,
  };
  const error = b.error();
  return error === null ? { ok: true, value: result } : { ok: false, error };
}
