import type { Fact, ReplayBundle } from "@flatline/catalog-types";
import type { PowerSample } from "./power-data.js";

export interface DeviceSample {
  readonly counted: Fact;
  readonly silent: number;
  readonly connected: number;
}

export interface DeviceHistory {
  readonly family: string;
  readonly samples: ReadonlyMap<number, DeviceSample>;
  readonly points: readonly PowerSample[];
}

export function deviceHistory(bundle: ReplayBundle): DeviceHistory[] {
  const groups = new Map<string, Map<number, DeviceSample>>();
  for (const bin of bundle.bins) {
    for (const [family, counts] of Object.entries(bundle.familyCounts[String(bin)] ?? {})) {
      const { expected, silent } = counts;
      if (
        expected === null ||
        silent === null ||
        expected.value <= 0 ||
        silent.value < 0 ||
        silent.value > expected.value
      )
        continue;
      const byBin = groups.get(family) ?? new Map<number, DeviceSample>();
      byBin.set(bin, {
        counted: expected,
        silent: silent.value,
        connected: expected.value - silent.value,
      });
      groups.set(family, byBin);
    }
  }
  return [...groups]
    .map(([family, samples]) => ({
      family,
      samples,
      points: bundle.bins.map((t): PowerSample => [t, samples.get(t)?.connected ?? null]),
    }))
    .sort((a, b) => b.samples.size - a.samples.size || a.family.localeCompare(b.family));
}
