// Observed values and source selection shared by generation and other electricity context.
import { parsePublicPower } from "@flatline/adapters";
import { OPERATOR_ZONE } from "./operator-reshape.ts";
import type { SourceResult } from "./http.ts";
import { LIVE_EVENT } from "./to-build-input.ts";

export const publicPowerPath = (zone: string): string =>
  `fixtures/energy-charts/${LIVE_EVENT}/public_power.${zone.toLowerCase()}.json`;

export function publicPowerFeeds(
  zone: string,
  results: readonly SourceResult[],
): { readonly id: string; readonly body: unknown }[] {
  const path = publicPowerPath(zone);
  const optional = [
    results.find((r) => OPERATOR_ZONE[r.id] === zone),
    results.find((r) => r.id === "energy-charts"),
  ];
  return optional.flatMap((r) => {
    const body = r?.files[path];
    return r?.answered === true && body != null ? [{ id: r.id, body }] : [];
  });
}

/** The two series that are not generation and are published beside it. */
export const LOAD = /^load$/i;
export const EXCHANGE = /^(cross border|import balance)/i;

/** Per series that `keep` takes and that has a figure between `from` and `until`: time to megawatts. */
export function figures(
  body: unknown,
  zone: string,
  from: number,
  until: number,
  keep: (name: string) => boolean,
): [string, Map<number, number>][] {
  const parsed = parsePublicPower(body, zone);
  if (!parsed.ok) return [];
  const out: [string, Map<number, number>][] = [];
  for (const s of parsed.witness.series) {
    if (!keep(s.signal)) continue;
    const points =
      s.kind === "irregular"
        ? s.points.map((p) => [p.t, p.value] as const)
        : s.values.map((v, i) => [s.from + i * s.step, v] as const);
    const at = new Map<number, number>();
    for (const [t, v] of points) if (v !== null && t >= from && t <= until) at.set(t, v);
    if (at.size > 0) out.push([s.signal, at]);
  }
  return out;
}

/** Guess the published interval from its time axis, including points with missing load. */
export function powerCadence(body: unknown): number | null {
  const b = body as { unix_seconds?: unknown; intervalSeconds?: number } | null;
  if (b?.intervalSeconds != null) return b.intervalSeconds;
  if (!Array.isArray(b?.unix_seconds)) return null;
  const times = b.unix_seconds.filter((t: unknown): t is number => typeof t === "number");
  const gaps = times
    .slice(1)
    .map((t, i) => t - (times[i] as number))
    .filter((v) => v > 0);
  return gaps.length === 0 ? null : Math.min(...gaps);
}
