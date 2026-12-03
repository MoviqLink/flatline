// The live bundle is written with every `stride`-th bin, counted back from the last bin, so that
// the last bin is always kept and the file stays inside the catalogue's size budget.
import { validateReplayBundle } from "@flatline/catalog-types";
import type { ReplayBundle } from "@flatline/catalog-types";
import { MAX_BUNDLE_BYTES, STRIDES, gzipBytes, serialise } from "../build-catalog/budget.ts";

function pick<T>(map: Readonly<Record<string, T>>, keep: ReadonlySet<number>): Record<string, T> {
  return Object.fromEntries(Object.entries(map).filter(([k]) => keep.has(Number(k))));
}

export function thin(b: ReplayBundle, stride: number): ReplayBundle {
  const last = b.bins.length - 1;
  const keepIdx = new Set(b.bins.map((_, i) => i).filter((i) => (last - i) % stride === 0));
  const bins = b.bins.filter((_, i) => keepIdx.has(i));
  const keep = new Set(bins);
  const byZone = <T>(m: Readonly<Record<string, Readonly<Record<string, T>>>>) =>
    Object.fromEntries(Object.entries(m).map(([z, v]) => [z, pick(v, keep)]));
  return {
    ...b,
    bins,
    results: byZone(b.results),
    hindsight: byZone(b.hindsight),
    series: Object.fromEntries(
      Object.entries(b.series).map(([z, list]) => [
        z,
        list.map((s) => ({ ...s, points: s.points.filter((p) => keep.has(p.t)) })),
      ]),
    ),
    beaconCells: pick(b.beaconCells, keep),
    familyCounts: pick(b.familyCounts, keep),
  };
}

export type Fit =
  { ok: true; text: string; stride: number; bytes: number } | { ok: false; error: string };

/** The finest stride whose compressed size is inside the budget. */
export function fitLive(b: ReplayBundle): Fit {
  for (const stride of STRIDES) {
    const t = thin(b, stride);
    const text = serialise(t);
    const bytes = gzipBytes(text);
    if (bytes > MAX_BUNDLE_BYTES) continue;
    const v = validateReplayBundle(JSON.parse(text));
    return v.ok
      ? { ok: true, text, stride, bytes }
      : { ok: false, error: `live bundle invalid at ${v.path}` };
  }
  return { ok: false, error: "the live bundle does not fit the size budget at any stride" };
}
