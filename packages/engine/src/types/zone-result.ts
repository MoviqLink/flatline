import type { Fact } from "./fact.js";
import type { Bin } from "./witness.js";
import type { BlockId, FamilyId, Zone } from "./zone.js";

export type BaselineKind = "hour_of_week" | "same_day";
export type Kind = "electrical" | "internet_disruption" | "undetermined";
export type Level = "none" | "watch" | "confirmed";

export interface IntervalFact {
  /** null = unbounded (Requirement 22.3). */
  readonly lower: Fact | null;
  readonly upper: Fact;
  /** Not a Fact. */
  readonly intervalWidened: boolean;
  /** Requirement 15.9 / 20.10. Not a Fact. */
  readonly fullRangeNoBetaFit: boolean;
}

export interface ZoneResult {
  readonly zone: Zone;
  readonly bin: Bin;
  /** One Fact with no interval. */
  readonly pOutage: Fact;
  readonly level: Level;
  readonly alert: boolean;
  readonly episode: {
    readonly open: boolean;
    readonly openedAt: Bin | null;
    readonly recovering: boolean;
  };
  /** null at level "none". */
  readonly kind: Kind | null;
  readonly kindLabel: string | null;
  readonly fusedDarkShare: Fact;
  readonly fusedDarkShareInterval: IntervalFact;
  readonly familyDarkShares: Readonly<Record<FamilyId, { mean: Fact; interval: IntervalFact }>>;
  readonly magnitude: Fact | null;
  readonly magnitudeInterval: IntervalFact | null;
  readonly magnitudeCalibration: "calibrated" | "uncalibrated" | null;
  readonly magnitudeMissingReason: "population_missing" | "zero_dark_share" | null;
  readonly attribution: {
    readonly kind: Kind;
    readonly statistic: number;
    readonly lowerThreshold: number;
    readonly upperThreshold: number;
    readonly decidedAt: Bin | null;
    readonly attributionCalibration: "calibrated" | "uncalibrated";
  };
  /** True inside the late window. */
  readonly provisional: boolean;
  /** True only on a hindsight curve point. */
  readonly hindsight: boolean;
  readonly baselines: Readonly<Record<FamilyId, { kind: BaselineKind; weeks: number }>>;
  readonly witnesses: {
    readonly used: readonly FamilyId[];
    readonly stale: readonly FamilyId[];
    readonly unreachable: readonly FamilyId[];
    readonly noBaseline: readonly FamilyId[];
    readonly baselineTooShort: readonly FamilyId[];
    readonly noSpread: readonly FamilyId[];
    readonly routesStatus: "intact" | "not_intact" | "no_data";
  };
  readonly note: "No witnesses here" | null;
  readonly disagreements: readonly {
    families: readonly [FamilyId, FamilyId];
    a: Fact;
    b: Fact;
  }[];
  readonly creditLines: readonly string[];
  readonly supportingFamilies: readonly FamilyId[];
  readonly supportingBlocks: readonly BlockId[];
}
