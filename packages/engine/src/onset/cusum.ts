/**
 * Piece 6: onset (Requirement 17).
 *
 * One capped CUSUM of the evidence per family, `S = min(cap, max(0, S + e))`, with no drift term
 * and `cap = 2 × onsetThreshold`. It runs on the time of the data (the bin the evidence is about),
 * never on the time of arrival. Inside a block the family sums combine as a weighted mean and the
 * zone statistic is the sum over blocks. Pure: the threshold and the cap come from the settings.
 */
import { blockWeights } from "../p-outage/block-weights.js";
import type { DetectorSettings } from "../types/settings.js";
import type { Bin } from "../types/witness.js";
import type { BlockId, FamilyId } from "../types/zone.js";

/** The state of one family in one zone: two numbers. */
export interface FamilyCusum {
  readonly cusum: number;
  /** The last bin at which the CUSUM stood at zero, or null while it has never been seen there. */
  readonly lastZeroBin: Bin | null;
}

export const INITIAL_CUSUM: FamilyCusum = { cusum: 0, lastZeroBin: null };

/** The threshold the CUSUM uses: the derived one times the calibration factor (Requirement 17.3). */
export function onsetThreshold(settings: Pick<DetectorSettings, "onsetThreshold">): number {
  return settings.onsetThreshold;
}

/** Twice the threshold, so that the CUSUM can come back down when the evidence turns negative. */
export function onsetCap(settings: Pick<DetectorSettings, "onsetThreshold">): number {
  return 2 * onsetThreshold(settings);
}

/**
 * One step of the recursion. Evidence that is missing (null, undefined, NaN) adds nothing, so the
 * CUSUM does not rise on such a bin (Requirement 17.6).
 */
export function cusumStep(
  previous: number,
  evidence: number | null | undefined,
  cap: number,
): number {
  const e = evidence === null || evidence === undefined || Number.isNaN(evidence) ? 0 : evidence;
  return Math.min(cap, Math.max(0, previous + e));
}

/** One step of a family, remembering the bin at which it last stood at zero. */
export function familyCusumStep(
  state: FamilyCusum,
  evidence: number | null | undefined,
  bin: Bin,
  cap: number,
): FamilyCusum {
  const cusum = cusumStep(state.cusum, evidence, cap);
  return { cusum, lastZeroBin: cusum === 0 ? bin : state.lastZeroBin };
}

/** The weighted mean of the family sums of one block. */
export function blockStatistic(values: readonly number[], weights: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) sum += (weights[i] ?? 0) * (values[i] ?? 0);
  return sum;
}

/** One family of the zone at one bin, as the onset statistic reads it. */
export interface FamilyOnsetInput {
  readonly family: FamilyId;
  readonly block: BlockId;
  readonly state: FamilyCusum;
  /** Devices expected in this bin; 0 for a level or grid family. */
  readonly devicesExpected: number;
}

export interface OnsetStatistic {
  /** The sum of the block statistics: the number compared with the threshold. */
  readonly zone: number;
  /** The block statistic of each block, kept for the "confirmed" level (Requirement 21). */
  readonly blocks: Readonly<Record<BlockId, number>>;
  /** The onset (Requirement 17.5), or null when no contributing family has a recorded zero. */
  readonly onsetBin: Bin | null;
}

/**
 * The block statistics, their sum, and the onset bin, from the family states of one bin.
 *
 * A family contributes when it has weight above zero in its block and a CUSUM above zero. The
 * onset is the earliest `lastZeroBin` among the contributing families (science.md piece 6): the
 * first moment at which any family that feeds the crossing began to rise.
 */
export function onsetStatistic(families: readonly FamilyOnsetInput[]): OnsetStatistic {
  const byBlock = new Map<BlockId, FamilyOnsetInput[]>();
  for (const f of families) {
    const members = byBlock.get(f.block);
    if (members === undefined) byBlock.set(f.block, [f]);
    else members.push(f);
  }
  const blocks: Record<BlockId, number> = {};
  let zone = 0;
  let onsetBin: Bin | null = null;
  for (const [block, members] of byBlock) {
    const weights = blockWeights(members.map((m) => m.devicesExpected));
    const statistic = blockStatistic(
      members.map((m) => m.state.cusum),
      weights,
    );
    blocks[block] = statistic;
    zone += statistic;
    members.forEach((m, i) => {
      const contributes = (weights[i] ?? 0) > 0 && m.state.cusum > 0;
      const zero = m.state.lastZeroBin;
      if (contributes && zero !== null && (onsetBin === null || zero < onsetBin)) onsetBin = zero;
    });
  }
  return { zone, blocks, onsetBin };
}

/** The statistic has crossed the threshold when it reaches or exceeds it (hand example, piece 6). */
export function crossesThreshold(statistic: number, threshold: number): boolean {
  return statistic >= threshold;
}
