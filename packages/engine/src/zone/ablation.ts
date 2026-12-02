/**
 * The ablation switch (Requirement 26.12, 26.13). A piece named in `ablate` is replaced by its
 * neutral version, one piece at a time, by the same detector and not by a second one. The
 * switch is plain data in the arguments of one update, so the engine stays pure; the default is
 * the empty list, which leaves every output as it was.
 */

/** The nine pieces of the model, in the order of `science.md`. */
export const ABLATABLE_PIECES = [
  "baseline",
  "fleet-drift",
  "evidence",
  "family-dark-share",
  "late-data",
  "onset",
  "hidden-markov",
  "attribution",
  "fused-dark-share",
] as const;

export type AblatablePiece = (typeof ABLATABLE_PIECES)[number];

/** What each piece is replaced by. The scoreboard prints these sentences. */
export const ABLATION_NEUTRAL: Readonly<Record<AblatablePiece, string>> = {
  baseline:
    "p0, median and spread replaced by one global constant: p0 = 0.01 for a device Family, median 0 and spread 1 for a level signal",
  "fleet-drift": "the Fleet_Drift is fixed at 1, so the devices expected are never rescaled",
  evidence: "the level gate disabled: the innovation gate is infinite, so no innovation is gated",
  "family-dark-share":
    "the window replaced by the Jeffreys prior alone: every Family reads 0 silent of n",
  "late-data":
    "the replay disabled: a bin is scored once, at arrival, and a late delivery is dropped",
  onset: "the Evidence fed to every CUSUM replaced by 0 in every bin",
  "hidden-markov": "the zone Evidence E of the two-state model replaced by 0 in every bin",
  attribution: "every attribution weight set to 0, so the kind stays undetermined",
  "fused-dark-share":
    "no cross-Block combination: the fused figure is the one Block with the smallest variance",
};

export function isAblated(
  ablate: readonly AblatablePiece[] | undefined,
  piece: AblatablePiece,
): boolean {
  return ablate !== undefined && ablate.includes(piece);
}
