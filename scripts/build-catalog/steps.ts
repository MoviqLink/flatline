// The engine steps of one zone: the Detector_Run of `npm run validate` (runZoneWindow) bin by
// bin, then the engine Hindsight_Run over the same observations. No second runner.
import { createZoneState, hindsightCurve } from "@flatline/engine";
import type { ZoneEngineState, ZoneResult } from "@flatline/engine";
import { runZoneWindow } from "../validate/detector-run.ts";
import type { SourceId } from "../validate/detector-descriptors.ts";
import type { BuildInput, Built, ZoneInput } from "./types.ts";
import { ENGINE_BIN_SECONDS } from "./types.ts";

export interface ZoneRun {
  readonly zone: string;
  /** One per Engine_Bin. */
  readonly results: readonly ZoneResult[];
  /** Engine state after each Engine_Bin. */
  readonly states: readonly ZoneEngineState[];
  /** The hindsight curve, one per Engine_Bin. */
  readonly hindsight: readonly ZoneResult[];
}

export function runZone(z: ZoneInput, input: BuildInput): Built<ZoneRun> {
  const n = input.binCount;
  const results: ZoneResult[] = [];
  const all = new Set(Array.from({ length: n }, (_, i) => i));
  const summary = runZoneWindow(
    {
      zone: z.zone,
      start: input.start,
      sources: [...new Set(z.descriptors.flatMap((d) => d.sourceIds))].sort() as SourceId[],
      descriptors: z.descriptors,
      observations: z.observations,
      reports: z.reports,
      gridWitness: false,
      probes: 0,
    },
    { settings: input.settings, counts: input.counts, ablate: [] },
    { bins: n, keepStateAt: all, onBin: (_bin, r) => results.push(r) },
  );
  if (summary.error !== null) return { ok: false, error: `${z.zone}: ${summary.error}` };
  const states = results.map((_, i) => summary.states.get(i) as ZoneEngineState);
  const curve = hindsightCurve({
    zone: z.zone,
    descriptors: z.descriptors,
    settings: input.settings,
    counts: input.counts,
    ablate: [],
    snapshot: createZoneState(z.zone, input.start),
    lastBin: input.start + (n - 1) * ENGINE_BIN_SECONDS,
    observations: z.observations.flat(),
    reports: z.reports.flat(),
    retrievedAt: input.start + (n - 1) * ENGINE_BIN_SECONDS,
  });
  if (!curve.ok) return { ok: false, error: `${z.zone} hindsight: ${JSON.stringify(curve.error)}` };
  return { ok: true, value: { zone: z.zone, results, states, hindsight: curve.value } };
}
