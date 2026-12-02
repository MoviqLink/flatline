/**
 * Piece 9: fused dark share (Requirement 20). Pure, and memoryless: it reads the family
 * estimates of one bin and nothing else.
 *
 * Inside a block the family means are averaged with weights proportional to 1 / variance that add
 * up to one, and the block variance is (Σ wᵢ σᵢ)², the squared weighted mean of the standard
 * deviations, so a block is never narrower than its best family (families of a block are
 * correlated). Across independent blocks information adds:
 *
 *   info = Σ_b 1 / var_b,   mean = Σ_b mean_b / var_b / info,   variance = 1 / info
 *
 * A zone with one family, or one block, returns that estimate unchanged. Only detecting families
 * count. When two detecting families differ by more than `disagreementThreshold` the result lists
 * both means, so the fused number is never shown alone.
 */
import type { EngineResult } from "../types/errors.js";
import type { DetectorSettings } from "../types/settings.js";
import type { BlockId, FamilyId } from "../types/zone.js";
import type { BetaInterval } from "../stats/beta.js";
import { darkShareInterval } from "./interval.js";

type FusionSettings = Pick<
  DetectorSettings,
  "disagreementThreshold" | "fusionVarianceRule" | "intervalLowerQuantile" | "intervalUpperQuantile"
>;

/** The only variance rule this module implements; the settings file must name it. */
export const FUSION_VARIANCE_RULE = "(Σ wᵢ σᵢ)²";

/** The estimate of one family in one bin, as piece 4 gives it. */
export interface FusionFamily {
  readonly family: FamilyId;
  readonly block: BlockId;
  /** Whether the family is a detecting family; the others are left out. */
  readonly detecting: boolean;
  readonly mean: number;
  readonly variance: number;
}

/** A mean and a variance. */
export interface Moments {
  readonly mean: number;
  readonly variance: number;
}

export interface FamilyMean {
  readonly family: FamilyId;
  readonly mean: number;
}

export interface Disagreement {
  readonly families: readonly [FamilyId, FamilyId];
  readonly a: number;
  readonly b: number;
}

export interface FusedDarkShare extends Moments {
  readonly interval: BetaInterval;
  /** How many independent blocks fed the estimate. */
  readonly blocks: number;
  /** Every detecting family's own mean, so a disagreement is never averaged away. */
  readonly familyMeans: readonly FamilyMean[];
  /** Pairs of families whose means differ by more than the threshold; empty when they agree. */
  readonly disagreements: readonly Disagreement[];
}

/** The weights of a block: proportional to 1 / variance, adding up to one. */
export function inverseVarianceWeights(variances: readonly number[]): readonly number[] {
  const info = variances.map((v) => 1 / v);
  const total = info.reduce((sum, i) => sum + i, 0);
  return info.map((i) => i / total);
}

/** One block: inverse-variance weighted mean and the variance (Σ wᵢ σᵢ)². */
export function combineBlock(families: readonly Moments[]): Moments {
  const only = families.length === 1 ? families[0] : undefined;
  if (only !== undefined) return { mean: only.mean, variance: only.variance };
  const w = inverseVarianceWeights(families.map((f) => f.variance));
  const mean = families.reduce((sum, f, i) => sum + (w[i] ?? 0) * f.mean, 0);
  const sigma = families.reduce((sum, f, i) => sum + (w[i] ?? 0) * Math.sqrt(f.variance), 0);
  return { mean, variance: sigma * sigma };
}

/** Independent blocks: information adds. */
export function combineBlocks(blocks: readonly Moments[]): Moments {
  const only = blocks.length === 1 ? blocks[0] : undefined;
  if (only !== undefined) return { mean: only.mean, variance: only.variance };
  const info = blocks.reduce((sum, b) => sum + 1 / b.variance, 0);
  const mean = blocks.reduce((sum, b) => sum + b.mean / b.variance, 0) / info;
  return { mean, variance: 1 / info };
}

function disagreementsOf(
  families: readonly FusionFamily[],
  threshold: number,
): readonly Disagreement[] {
  const out: Disagreement[] = [];
  families.forEach((x, i) => {
    for (const y of families.slice(i + 1)) {
      if (Math.abs(x.mean - y.mean) > threshold) {
        out.push({ families: [x.family, y.family], a: x.mean, b: y.mean });
      }
    }
  });
  return out;
}

/**
 * The fused dark share of one bin, or `null` when no detecting family has an estimate (the
 * caller says "no witnesses here"). A mean outside 0 to 1 or a variance that is not above 0 is an
 * `out_of_range` error and a non-finite one a `non_finite_input` error. A settings file that
 * names another variance rule is an `invalid_settings` error.
 */
export function fuseDarkShare(
  input: readonly FusionFamily[],
  settings: FusionSettings,
): EngineResult<FusedDarkShare | null> {
  if (settings.fusionVarianceRule !== FUSION_VARIANCE_RULE) {
    return {
      ok: false,
      error: {
        code: "invalid_settings",
        path: "fusionVarianceRule",
        reason: "unsupported rule",
      },
    };
  }
  const families = input.filter((f) => f.detecting);
  for (const f of families) {
    if (!Number.isFinite(f.mean) || !Number.isFinite(f.variance)) {
      return { ok: false, error: { code: "non_finite_input", path: f.family } };
    }
    if (f.mean < 0 || f.mean > 1 || !(f.variance > 0)) {
      return { ok: false, error: { code: "out_of_range", path: f.family, unit: "share" } };
    }
  }
  if (families.length === 0) return { ok: true, value: null };

  const byBlock = new Map<BlockId, FusionFamily[]>();
  for (const f of families) byBlock.set(f.block, [...(byBlock.get(f.block) ?? []), f]);
  const fused = combineBlocks([...byBlock.values()].map((members) => combineBlock(members)));

  const means = families.map((f) => f.mean);
  const mean = Math.min(Math.max(fused.mean, Math.min(...means)), Math.max(...means));
  return {
    ok: true,
    value: {
      mean,
      variance: fused.variance,
      interval: darkShareInterval(mean, fused.variance, settings),
      blocks: byBlock.size,
      familyMeans: families.map((f) => ({ family: f.family, mean: f.mean })),
      disagreements: disagreementsOf(families, settings.disagreementThreshold),
    },
  };
}
