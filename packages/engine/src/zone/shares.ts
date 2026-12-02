/**
 * Steps 7 and 12 of one update: the dark share of each detecting device Family (piece 4) and the
 * fused dark share of the bin (piece 9). Pure.
 *
 * The windows are cut when an Episode opens or closes, and the cut is only known after the
 * Episode step (step 10), which itself reads the fused share. The zone step therefore calls
 * `darkShares` once with `cut = false`, and again with `cut = true` when the Episode changed.
 */
import { updateFamilyDarkShare } from "../dark-share/family-dark-share.js";
import type { DarkShareEstimate } from "../dark-share/family-dark-share.js";
import { fuseDarkShare } from "../dark-share/fused-dark-share.js";
import type { FusedDarkShare, FusionFamily } from "../dark-share/fused-dark-share.js";
import type { DetectorSettings } from "../types/settings.js";
import type { FamilyId } from "../types/zone.js";
import { isAblated } from "./ablation.js";
import type { AblatablePiece } from "./ablation.js";
import { inStatistics } from "./family-bin.js";
import type { FamilyBin } from "./family-bin.js";
import type { FamilyState } from "./types.js";

export interface DarkShares {
  /** The window to keep for each Family. */
  readonly windows: Readonly<Record<FamilyId, readonly number[]>>;
  readonly estimates: Readonly<Record<FamilyId, DarkShareEstimate>>;
  readonly fused: FusedDarkShare | null;
}

/** True for a Family whose silence is counted as a dark share: a detecting device Family. */
function hasShare(f: FamilyBin): boolean {
  return f.desc.detects && (f.desc.type === "device" || f.desc.type === "heartbeat");
}

export function darkShares(
  fams: readonly FamilyBin[],
  previous: Readonly<Record<FamilyId, FamilyState>>,
  cut: boolean,
  settings: DetectorSettings,
  ablate?: readonly AblatablePiece[],
): DarkShares {
  const windows: Record<FamilyId, readonly number[]> = {};
  const estimates: Record<FamilyId, DarkShareEstimate> = {};
  const input: FusionFamily[] = [];
  const priorOnly = isAblated(ablate, "family-dark-share");
  for (const f of fams) {
    const family = f.desc.family;
    const before = priorOnly ? [] : (previous[family]?.darkShareWindow ?? []);
    windows[family] = cut ? [] : before;
    if (!hasShare(f) || !inStatistics(f) || f.n === 0) continue;
    const r = updateFamilyDarkShare(before, priorOnly ? 0 : f.k, f.n, cut, settings);
    if (!r.ok) continue;
    windows[family] = r.value.window;
    const est = r.value.estimate;
    if (est === null) continue;
    estimates[family] = est;
    input.push({
      family,
      block: f.desc.block,
      detecting: true,
      mean: est.mean,
      variance: est.variance,
    });
  }
  const one = isAblated(ablate, "fused-dark-share") ? loneBlock(input) : input;
  const fused = fuseDarkShare(one, settings);
  return { windows, estimates, fused: fused.ok ? fused.value : null };
}

/** Ablation of piece 9: only the Block with the smallest variance, so nothing is combined across. */
function loneBlock(input: readonly FusionFamily[]): readonly FusionFamily[] {
  let best: FusionFamily | undefined;
  for (const f of input) if (best === undefined || f.variance < best.variance) best = f;
  return best === undefined ? input : input.filter((f) => f.block === best.block);
}
