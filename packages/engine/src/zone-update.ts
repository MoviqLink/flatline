/**
 * One zone update (Requirements 1, 12, 24, 27): the only module that calls across the pieces.
 *
 * `updateZone` checks the input (step 1), hands observations of bins already scored to the late
 * window (step 2: they replace their entry and the zone is replayed from the snapshot), scores
 * the new bin with the zone step (`zone/step.ts`, steps 3 to 13) and advances the window
 * (step 14). The state is plain data. The caller keeps it between runs and passes it back.
 *
 * Bins are fed in order. A bin that is older than the late window is refused for that
 * observation only, and the rest of the update goes on (Requirement 16.3). Delivering heartbeat
 * reports of a device and bin again merges their times with those already stored.
 */
import { routesYesNo, yesNoWeights } from "./attribution/weights.js";
import {
  advanceWindow,
  createLateWindow,
  isProvisional,
  observationKey,
  recordObservation,
} from "./late-data/late-window.js";
import type { LateObservation, LateWindow } from "./late-data/late-window.js";
import { assembleZoneResult } from "./levels/assemble.js";
import type { EngineError, EngineResult } from "./types/errors.js";
import type { ZoneResult } from "./types/zone-result.js";
import { isAblated } from "./zone/ablation.js";
import { checkInputs, reportEntries, toEntries } from "./zone/input.js";
import type { UpdateArgs } from "./zone/input.js";
import { initialZoneState, makeStep } from "./zone/step.js";
import type { StepContext } from "./zone/step.js";
import type { StepValue, ZoneEngineState, ZoneState } from "./zone/types.js";

export type { UpdateArgs } from "./zone/input.js";
export type {
  BinView,
  FamilyState,
  FamilyType,
  StepValue,
  ZoneEngineState,
  ZoneSignal,
  ZoneState,
  ZoneWitness,
} from "./zone/types.js";

export interface ZoneUpdate {
  /** The result for the latest bin scored. */
  readonly result: ZoneResult;
  readonly state: ZoneEngineState;
  /** Observations refused as too late; the rest of the update went on. */
  readonly rejected: readonly EngineError[];
}

type Window = LateWindow<ZoneState, StepValue>;

/** Merge heartbeat reports delivered again for a family and bin with those already stored. */
function merged(window: Window, o: LateObservation<StepValue>): LateObservation<StepValue> {
  const old = window.observations[observationKey(o)]?.value;
  if (o.value.kind !== "reports" || old === undefined || old.kind !== "reports") return o;
  const devices: Record<string, { source: string; ts: readonly number[] }> = { ...old.devices };
  for (const [id, d] of Object.entries(o.value.devices)) {
    const before = devices[id]?.ts ?? [];
    devices[id] = {
      source: d.source,
      ts: [...new Set([...before, ...d.ts])].sort((a, b) => a - b),
    };
  }
  return { ...o, value: { kind: "reports", devices } };
}

/** Initial state of a zone that has no history; the first bin scored is `bin`. */
export function createZoneState(zone: string, bin: number): ZoneEngineState {
  const core = initialZoneState();
  return { zone, core, window: createLateWindow<ZoneState, StepValue>(core, bin) };
}

export function updateZone(
  a: UpdateArgs & { readonly prior: ZoneEngineState | null },
): EngineResult<ZoneUpdate> {
  const bad = checkInputs(a);
  if (bad !== null) return { ok: false, error: bad };
  const w = yesNoWeights(routesYesNo(a.counts), a.settings.attributionJeffreysPrior);
  if (!w.ok) return w;
  const ctx: StepContext = {
    zone: a.zone,
    descriptors: [...a.descriptors].sort((x, y) =>
      x.family < y.family ? -1 : x.family > y.family ? 1 : 0,
    ),
    settings: a.settings,
    counts: a.counts,
    weights: { routes: w.value, battery: null },
    ablate: a.ablate ?? [],
  };
  const step = makeStep(ctx);
  const prior = a.prior ?? createZoneState(a.zone, a.bin);
  let window: Window = prior.window;
  let core: ZoneState = prior.core;
  const rejected: EngineError[] = [];
  const entries = [...toEntries(a), ...reportEntries(a)].filter((o) => o.bin <= a.bin);

  // Ablation of piece 5: a late delivery is dropped, so no bin is ever replayed.
  const late = isAblated(a.ablate, "late-data")
    ? []
    : entries.filter((e) => e.bin < window.nextBin);
  for (const o of late) {
    const r = recordObservation(window, core, merged(window, o), step);
    window = r.window;
    core = r.state;
    if (!r.accepted) rejected.push({ code: "too_late", family: o.family, bin: o.bin });
  }
  const fresh = entries.filter((e) => e.bin >= window.nextBin);
  const bins = [...new Set([...fresh.map((e) => e.bin), a.bin])].sort((x, y) => x - y);
  for (const b of bins) {
    if (b < window.nextBin) continue;
    const r = advanceWindow(
      window,
      core,
      b,
      fresh.filter((e) => e.bin === b),
      step,
      a.settings,
    );
    window = r.window;
    core = r.state;
  }
  const view = core.view;
  if (view === null || core.lastBin === null) {
    return { ok: false, error: { code: "non_finite_input", path: "bin" } };
  }
  const assembled = assembleZoneResult(
    {
      zone: a.zone,
      bin: core.lastBin,
      retrievedAt: a.retrievedAt,
      pOutage: view.pOutage,
      zoneStatistic: view.zoneStatistic,
      blockStatistics: view.blockStatistics,
      episode: view.episode,
      attribution: view.attribution,
      fusedDarkShare: view.fusedDarkShare,
      fusedInterval: view.fusedInterval,
      fusedSourceIds: view.fusedSourceIds,
      families: view.families,
      disagreements: view.disagreements,
      population: a.population ?? null,
      durationHours: view.durationHours,
      official: a.official ?? null,
      provisional: isProvisional(window, core.lastBin),
      hindsight: false,
      baselines: view.baselines,
      witnesses: view.witnesses,
      creditLines: view.creditLines,
      supportingFamilies: view.supportingFamilies,
    },
    a.settings,
  );
  if (!assembled.ok) return assembled;
  return {
    ok: true,
    value: { result: assembled.value, state: { zone: a.zone, core, window }, rejected },
  };
}
