/**
 * One bin of one zone, steps 3 to 13 of "Order of one update" (design). This is the step function
 * that the late window replays, so it reads only this bin's observations and the state carried
 * from the previous bin. It is the one module that calls across the nine pieces.
 */
import { attributionStep, INITIAL_ATTRIBUTION } from "../attribution/sprt.js";
import type { AttributionWeights } from "../attribution/sprt.js";
import { binWeight, frequencyWeight } from "../attribution/weights.js";
import type { BinContribution } from "../attribution/weights.js";
import type { BaselineOutcome } from "../baseline/baseline.js";
import { slotSecondsFor } from "../baseline/slot.js";
import type { LateObservation, ZoneStep } from "../late-data/late-window.js";
import { INITIAL_EPISODE, episodeStep } from "../levels/episode.js";
import { onsetCap, onsetStatistic } from "../onset/cusum.js";
import {
  pOutage as probability,
  restingState,
  forwardStep,
  zoneEvidence,
} from "../p-outage/hidden-markov.js";
import type { DetectorSettings } from "../types/settings.js";
import type { AttributionCounts } from "../types/witness.js";
import type { FamilyId, Zone } from "../types/zone.js";
import { isAblated } from "./ablation.js";
import type { AblatablePiece } from "./ablation.js";
import { deviceBin, routesBin } from "./device-family.js";
import { emptyFamilyState, inStatistics, keepFilters } from "./family-bin.js";
import type { FamilyBin, FamilyContext } from "./family-bin.js";
import { levelBin } from "./level-family.js";
import { darkShares } from "./shares.js";
import type { StepValue, ZoneState, ZoneWitness } from "./types.js";
import { buildView } from "./view.js";

/** What the step needs besides the state; plain data, fixed for one call. */
export interface StepContext {
  readonly zone: Zone;
  /** Sorted by family id, so the order of the input never reaches a sum. */
  readonly descriptors: readonly ZoneWitness[];
  readonly settings: DetectorSettings;
  readonly counts: AttributionCounts;
  readonly weights: AttributionWeights;
  /** Pieces replaced by their neutral version (ablation); absent means none. */
  readonly ablate?: readonly AblatablePiece[];
}

export function initialZoneState(): ZoneState {
  return {
    families: {},
    logOdds: null,
    episode: INITIAL_EPISODE,
    frozenBaselines: null,
    attribution: INITIAL_ATTRIBUTION,
    lastBin: null,
    view: null,
  };
}

function stepFamily(
  desc: ZoneWitness,
  state: ZoneState,
  obs: readonly LateObservation<StepValue>[],
  bin: number,
  ctx: StepContext,
): FamilyBin {
  const c: FamilyContext = {
    desc,
    bin,
    episodeStart: state.episode.open,
    frozen: state.frozenBaselines,
    settings: ctx.settings,
    obs,
    slotSeconds: desc.baselineSlot ?? slotSecondsFor(desc.family, ctx.settings),
    cusumCap: onsetCap(ctx.settings),
    ablate: ctx.ablate ?? [],
  };
  const prev = state.families[desc.family] ?? emptyFamilyState();
  if (desc.type === "device" || desc.type === "heartbeat") return deviceBin(prev, c);
  return desc.type === "level" ? levelBin(prev, c) : routesBin(prev, c);
}

/** What each attribution Family adds to the test in this bin (step 11). */
function contributions(fams: readonly FamilyBin[], zone: Zone): BinContribution[] {
  return fams
    .filter((f) => f.desc.feedsAttribution && f.desc.type === "level")
    .map((f) => {
      const evidence = f.hasEvidence ? f.evidence : null;
      const weight =
        f.desc.servedZones !== undefined
          ? frequencyWeight(zone, f.desc.servedZones, evidence)
          : (evidence ?? 0);
      return { family: f.desc.family, feedsAttribution: true, weight };
    });
}

/** The onset statistic of the families that are in the statistics. */
function onsetOf(stats: readonly FamilyBin[]): ReturnType<typeof onsetStatistic> {
  return onsetStatistic(
    stats.map((f) => ({
      family: f.desc.family,
      block: f.desc.block,
      state: { cusum: f.state.cusum, lastZeroBin: f.state.cusumLastZeroBin },
      devicesExpected: f.n,
    })),
  );
}

/** The zone step of one bin. */
export function zoneStep(
  ctx: StepContext,
  state: ZoneState,
  observations: readonly LateObservation<StepValue>[],
  bin: number,
): ZoneState {
  const s = ctx.settings;
  const byFamily = new Map<FamilyId, LateObservation<StepValue>[]>();
  for (const o of observations) byFamily.set(o.family, [...(byFamily.get(o.family) ?? []), o]);
  let fams = ctx.descriptors.map((d) =>
    stepFamily(d, state, byFamily.get(d.family) ?? [], bin, ctx),
  );
  const stats = fams.filter((f) => f.desc.detects && inStatistics(f));

  let onset = onsetOf(stats);
  const evidence = isAblated(ctx.ablate, "hidden-markov")
    ? 0
    : zoneEvidence(
        stats.map((f) => ({
          family: f.desc.family,
          block: f.desc.block,
          devicesExpected: f.n,
          evidence: f.evidence,
        })),
      );
  const logOdds =
    forwardStep({ logOdds: state.logOdds ?? restingState(s).logOdds }, evidence, s).logOdds + 0;
  const pOut = probability({ logOdds });

  let shares = darkShares(fams, state.families, false, s, ctx.ablate);
  const ep = episodeStep(
    state.episode,
    { bin, zoneStatistic: onset.zone, pOutage: pOut, fusedDarkShare: shares.fused?.mean ?? null },
    s,
  );
  if (ep.transition === "closed") {
    // The onset CUSUM restarts where the episode closes: the closing bin is computed after it.
    fams = fams.map((f) =>
      f.desc.detects ? { ...f, state: { ...f.state, cusum: 0, cusumLastZeroBin: bin } } : f,
    );
    onset = onsetOf(fams.filter((f) => f.desc.detects && inStatistics(f)));
  }
  if (ep.transition !== "none") shares = darkShares(fams, state.families, true, s, ctx.ablate);

  const freeze = state.episode.open || ep.state.open;
  const families: Record<FamilyId, ZoneState["families"][FamilyId]> = {};
  for (const f of fams) {
    const previous = state.families[f.desc.family] ?? emptyFamilyState();
    const next = freeze ? keepFilters(f.state, previous) : f.state;
    families[f.desc.family] = { ...next, darkShareWindow: shares.windows[f.desc.family] ?? [] };
  }
  let frozen = state.frozenBaselines;
  if (ep.transition === "opened") {
    const all: Record<string, BaselineOutcome> = {};
    for (const f of fams) Object.assign(all, f.outcomes);
    frozen = all;
  } else if (ep.transition === "closed") frozen = null;

  let attribution = ep.transition === "none" ? state.attribution : INITIAL_ATTRIBUTION;
  const routesRatio = fams.map((f) => f.ratio).find((r) => r !== null) ?? null;
  if (ep.state.open && !isAblated(ctx.ablate, "attribution")) {
    attribution = attributionStep(
      attribution,
      {
        bin,
        binWeight: binWeight(contributions(fams, ctx.zone)),
        routesRatio,
        batteryChange: false,
      },
      ctx.weights,
      s,
    );
  }
  const view = buildView({
    bin,
    fams,
    onset,
    pOutage: pOut,
    episode: ep,
    attribution,
    shares,
    counts: ctx.counts,
    routesRatio,
    settings: s,
  });
  return {
    families,
    logOdds,
    episode: ep.state,
    frozenBaselines: frozen,
    attribution,
    lastBin: bin,
    view,
  };
}

/** The step in the shape the late window wants. */
export function makeStep(ctx: StepContext): ZoneStep<ZoneState, StepValue> {
  return (state, observations, bin) => zoneStep(ctx, state, observations, bin);
}
