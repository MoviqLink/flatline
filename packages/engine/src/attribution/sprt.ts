/**
 * Piece 8, the sequential probability ratio test between "power" and "internet only"
 * (Requirement 19). Pure: one step per Bin, a handful of numbers of state.
 *
 * The statistic starts at zero when an Episode opens: the caller starts a new test with
 * `INITIAL_ATTRIBUTION`. It adds the weights of `weights.ts`. At the first Bin where it reaches a
 * threshold, the statistic is set to that threshold, the answer is fixed and every later weight is
 * ignored until the Episode closes (Requirement 19.22). A late observation changes the answer only
 * because the Late_Window replay runs these steps again from its copy of the state.
 *
 * The statistic is a decision score and not a calibrated likelihood ratio: consecutive Bins of one
 * demand series are correlated. Absorption bounds the effect.
 */
import type { DetectorSettings } from "../types/settings.js";
import type { Kind } from "../types/zone-result.js";
import type { Bin } from "../types/witness.js";
import {
  routesStatus,
  routesWeight,
  type AttributionCalibration,
  type RoutesStatus,
  type YesNoWeights,
} from "./weights.js";

export type AttributionSettings = Pick<
  DetectorSettings,
  "sprtUpper" | "sprtLower" | "routesIntactThreshold"
>;

export interface AttributionState {
  readonly statistic: number;
  /** The kind fixed at the first crossing, or null while the test sits between the thresholds. */
  readonly decided: "electrical" | "internet_disruption" | null;
  readonly decidedAt: Bin | null;
  /** What the one routes observation of the Episode was; "no_data" until a ratio is seen. */
  readonly routes: RoutesStatus;
  /** The one battery observation of the Episode has been counted. */
  readonly batteryCounted: boolean;
}

/** A new test, started when an Episode opens. */
export const INITIAL_ATTRIBUTION: AttributionState = {
  statistic: 0,
  decided: null,
  decidedAt: null,
  routes: "no_data",
  batteryCounted: false,
};

/** What one Bin gives the test. */
export interface AttributionInput {
  readonly bin: Bin;
  /** `binWeight` of the grid demand, frequency and any other per-Bin contribution. */
  readonly binWeight: number;
  /** The latest routing ratio, or null when there is none. Counted once per Episode. */
  readonly routesRatio: number | null;
  /** A browser battery change from charging to battery was seen. Counted once per Episode. */
  readonly batteryChange: boolean;
}

/** The yes-or-no weights; `battery` is null while no sentinel family exists. */
export interface AttributionWeights {
  readonly routes: YesNoWeights;
  readonly battery: YesNoWeights | null;
}

const finite = (x: number): number => (Number.isFinite(x) ? x : 0);

/** One Bin of the test. Once decided, the state does not move (routes are still recorded). */
export function attributionStep(
  state: AttributionState,
  input: AttributionInput,
  weights: AttributionWeights,
  settings: AttributionSettings,
): AttributionState {
  const seen =
    state.routes === "no_data"
      ? routesStatus(input.routesRatio, settings.routesIntactThreshold)
      : state.routes;
  const routesNew = state.routes === "no_data" && seen !== "no_data";
  const batteryNew = !state.batteryCounted && input.batteryChange && weights.battery !== null;
  const recorded = { routes: seen, batteryCounted: state.batteryCounted || batteryNew };
  if (state.decided !== null) return { ...state, ...recorded };

  let w = finite(input.binWeight);
  if (routesNew) w += routesWeight(seen, weights.routes);
  if (batteryNew && weights.battery !== null) w += weights.battery.yes;
  const statistic = state.statistic + w;

  if (statistic >= settings.sprtUpper) {
    return {
      ...state,
      ...recorded,
      statistic: settings.sprtUpper,
      decided: "electrical",
      decidedAt: input.bin,
    };
  }
  if (statistic <= settings.sprtLower) {
    return {
      ...state,
      ...recorded,
      statistic: settings.sprtLower,
      decided: "internet_disruption",
      decidedAt: input.bin,
    };
  }
  return { ...state, ...recorded, statistic };
}

/** The answer: the fixed kind, or `undetermined` while the statistic is between the thresholds. */
export function attributionKind(state: AttributionState): Kind {
  return state.decided ?? "undetermined";
}

/** The attribution of the zone result (Requirement 19.8, 19.13). */
export function attributionView(
  state: AttributionState,
  settings: AttributionSettings,
  calibration: AttributionCalibration,
): {
  readonly kind: Kind;
  readonly statistic: number;
  readonly lowerThreshold: number;
  readonly upperThreshold: number;
  readonly decidedAt: Bin | null;
  readonly attributionCalibration: AttributionCalibration;
  /** From the settings: a routing ratio at or above it is "intact". */
  readonly routesIntactThreshold: number;
  readonly routes: RoutesStatus;
} {
  return {
    kind: attributionKind(state),
    statistic: state.statistic,
    lowerThreshold: settings.sprtLower,
    upperThreshold: settings.sprtUpper,
    decidedAt: state.decidedAt,
    attributionCalibration: calibration,
    routesIntactThreshold: settings.routesIntactThreshold,
    routes: state.routes,
  };
}
