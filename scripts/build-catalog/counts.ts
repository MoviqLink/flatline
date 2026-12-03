// `familyCounts`: per kept bin and counted Family, the Facts "expected" and "silent", summed over
// the zones of the bundle. A Family the engine did not count in a bin has null for both, never 0.
// Finding of task 4.1: the engine result does not carry `n` and `k` of a heartbeat Family, but the
// state after the bin does (`gapRings`), and the engine exports `countHeartbeat`; silence.ts uses
// them, so the counts are the ones the engine scored.
import type { FamilyCounterBin, Fact } from "@flatline/catalog-types";
import type { ZoneWitness } from "@flatline/engine";
import { countAt } from "./silence.ts";
import type { ZoneRun } from "./steps.ts";
import type { BuildInput } from "./types.ts";

function fact(value: number, sourceId: readonly string[], bin: number): Fact {
  return {
    value,
    unit: "count",
    sourceId,
    observedAt: bin,
    retrievedAt: bin,
    certainty: "measured",
  };
}

/** Counted Families of the bundle (device and heartbeat), ascending, with their source ids. */
export function countedFamilies(input: BuildInput): Map<string, string[]> {
  const out = new Map<string, Set<string>>();
  for (const z of input.zones) {
    for (const d of z.descriptors) {
      if (d.type !== "device" && d.type !== "heartbeat") continue;
      const s = out.get(d.family) ?? new Set<string>();
      d.sourceIds.forEach((id) => s.add(id));
      out.set(d.family, s);
    }
  }
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, s]) => [f, [...s].sort()]));
}

export function familyCountsAt(
  input: BuildInput,
  runs: readonly ZoneRun[],
  i: number,
  bin: number,
): Record<string, FamilyCounterBin> {
  const out: Record<string, FamilyCounterBin> = {};
  for (const [family, sourceIds] of countedFamilies(input)) {
    let n = 0;
    let k = 0;
    let any = false;
    input.zones.forEach((z, zi) => {
      const d = z.descriptors.find((x: ZoneWitness) => x.family === family);
      const run = runs[zi];
      if (d === undefined || run === undefined) return;
      const c = countAt(d, z, run, i, bin, input.settings);
      if (c === null) return;
      any = true;
      n += c.n;
      k += c.k;
    });
    out[family] = any
      ? { expected: fact(n, sourceIds, bin), silent: fact(k, sourceIds, bin) }
      : { expected: null, silent: null };
  }
  return out;
}
