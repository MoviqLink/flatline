/**
 * The Dark_Share_Interval of piece 4, shared with piece 9 (Requirements 15.7 to 15.9, 15.12).
 *
 * It is the percentile range of the Beta that has the given mean and variance, with the two
 * quantiles read from the settings. It is widened until it contains the estimate, and it is the
 * full range 0 to 1, flagged, when no Beta fits. Pure. `intervalWidened` and `fullRangeNoBetaFit`
 * are fields of the output and not Facts.
 */
import { betaMatch, betaQuantile } from "../stats/beta.js";
import type { BetaInterval } from "../stats/beta.js";
import type { DetectorSettings } from "../types/settings.js";

type IntervalSettings = Pick<DetectorSettings, "intervalLowerQuantile" | "intervalUpperQuantile">;

/**
 * The interval of the Beta match of `mean` and `variance`, from the settings' lower to upper
 * quantile (0.05 and 0.95 in the committed file), widened to contain `mean` and clamped to 0..1.
 */
export function darkShareInterval(
  mean: number,
  variance: number,
  settings: IntervalSettings,
): BetaInterval {
  const shape = betaMatch(mean, variance);
  if (shape === null) {
    return { lower: 0, upper: 1, intervalWidened: false, fullRangeNoBetaFit: true };
  }
  const qLow = betaQuantile(settings.intervalLowerQuantile, shape.a, shape.b);
  const qHigh = betaQuantile(settings.intervalUpperQuantile, shape.a, shape.b);
  const lower = Math.min(qLow, mean);
  const upper = Math.max(qHigh, mean);
  return {
    lower: Math.max(0, lower),
    upper: Math.min(1, upper),
    intervalWidened: lower < qLow || upper > qHigh,
    fullRangeNoBetaFit: false,
  };
}
