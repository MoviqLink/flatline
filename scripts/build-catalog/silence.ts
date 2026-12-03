// Which devices of a zone are silent in a bin, as the engine judged them, and how many it counted.
// Probes: the silent ids of the device observation of the bin. Heartbeat Families: the engine own
// `countHeartbeat` and `isSilent` over the device rhythms (`gapRings`) of the state after the bin,
// at the engine evaluation time. Nothing is recounted by another rule.
import { countHeartbeat, evaluationTime, isSilent } from "@flatline/engine";
import type { DetectorSettings, DeviceRhythm, ZoneWitness } from "@flatline/engine";
import type { ZoneRun } from "./steps.ts";
import type { ZoneInput } from "./types.ts";

export interface BinCount {
  readonly n: number;
  readonly k: number;
  /** Ids judged silent in this bin. */
  readonly silent: ReadonlySet<string>;
}

type Rings = Readonly<Record<string, DeviceRhythm & { readonly source: string }>>;

/** The count of one counted Family in one zone and bin, or null when the engine has none. */
export function countAt(
  d: ZoneWitness,
  z: ZoneInput,
  run: ZoneRun,
  i: number,
  bin: number,
  settings: DetectorSettings,
): BinCount | null {
  if (d.type === "device") {
    const o = (z.observations[i] ?? []).find((x) => x.kind === "device" && x.family === d.family);
    if (o === undefined || o.kind !== "device") return null;
    const silent = new Set(o.silentDeviceIds);
    return { n: o.n, k: silent.size, silent };
  }
  if (d.type !== "heartbeat") return null;
  const fam = run.states[i]?.core.families[d.family];
  if (fam === undefined || fam.newestAt === null) return null;
  const rings: Rings = fam.gapRings;
  const ids = Object.keys(rings).sort();
  const tEval = evaluationTime(bin);
  const devices = ids.map((id) => ({
    state: rings[id] as DeviceRhythm,
    source: rings[id]?.source ?? "",
  }));
  const { n, k } = countHeartbeat(devices, tEval, settings);
  const silent = new Set<string>();
  for (const id of ids) {
    const r = rings[id] as DeviceRhythm & { source: string };
    const floor = settings.cadenceFloor[r.source];
    if (floor !== undefined && isSilent(r, tEval, floor, settings) === true) silent.add(id);
  }
  return { n, k, silent };
}
