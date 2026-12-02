/**
 * Levels, the alert and the kind label (Requirement 21).
 *
 * - `watch`: the zone statistic of piece 6 has crossed the onset threshold. One block is enough.
 * - `confirmed`: in addition, at least two independent blocks each stand above the block threshold
 *   `ln(1 / blockErrorRate)`. A family that does not detect never reaches this module: the caller
 *   builds the block statistics from detecting families only (`onsetStatistic`).
 * - Only `confirmed` raises the alert.
 * - The label is a function of the kind alone, so "power outage" and "blackout" can only appear
 *   for the electrical kind (Requirement 21.8, Property 16).
 *
 * Pure. No threshold is typed here: both come from the settings.
 */
import type { DetectorSettings } from "../types/settings.js";
import type { Kind, Level } from "../types/zone-result.js";
import type { BlockId } from "../types/zone.js";
import { crossesThreshold } from "../onset/cusum.js";

export type LevelThresholdSettings = Pick<DetectorSettings, "onsetThreshold" | "blockThreshold">;

export interface LevelInput {
  /** The zone statistic of piece 6: the sum of the block statistics. */
  readonly zoneStatistic: number;
  /** The block statistic of each block of detecting families. */
  readonly blockStatistics: Readonly<Record<BlockId, number>>;
}

export interface LevelDecision {
  readonly level: Level;
  /** True only at `confirmed` (Requirement 21.3). */
  readonly alert: boolean;
  /**
   * The blocks that support the level, ascending: at `confirmed` those above the block threshold,
   * at `watch` those with a block statistic above zero, at `none` none (Requirement 21.4).
   */
  readonly supportingBlocks: readonly BlockId[];
}

/** The order `none < watch < confirmed`, for comparing two levels. */
export function levelRank(level: Level): number {
  return level === "confirmed" ? 2 : level === "watch" ? 1 : 0;
}

/** The level of one bin from the zone statistic and the block statistics. */
export function computeLevel(input: LevelInput, settings: LevelThresholdSettings): LevelDecision {
  const blocks = Object.keys(input.blockStatistics).sort();
  const stat = (b: BlockId): number => input.blockStatistics[b] ?? 0;
  if (!crossesThreshold(input.zoneStatistic, settings.onsetThreshold)) {
    return { level: "none", alert: false, supportingBlocks: [] };
  }
  const above = blocks.filter((b) => stat(b) > settings.blockThreshold);
  if (above.length >= 2) return { level: "confirmed", alert: true, supportingBlocks: above };
  return { level: "watch", alert: false, supportingBlocks: blocks.filter((b) => stat(b) > 0) };
}

/** The label of a kind. Only the electrical kind may say "power outage" (Requirements 21.8, 21.9). */
export const KIND_LABELS: Readonly<Record<Kind, string>> = {
  electrical: "Power outage",
  internet_disruption: "Disruption, internet",
  undetermined: "Disruption, cause undetermined",
};

/** The Kind_Label of a result: null below `confirmed` or with no kind (Requirement 21.7, 21.8). */
export function kindLabel(level: Level, kind: Kind | null): string | null {
  if (level !== "confirmed" || kind === null) return null;
  return KIND_LABELS[kind];
}
