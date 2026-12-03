// The devices of one simulated zone and family: an id, a position near the zone centre, and the
// span during which the device is dark. Which devices go dark, and when each one comes back, are
// drawn from its own seeded stream.
import { hash, stream } from "./prng.ts";
import type { Scenario, ScenarioZone } from "./scenario-types.ts";

export interface SimDevice {
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
  /** Epoch seconds; null when the device stays lit. */
  readonly darkFrom: number | null;
  readonly darkUntil: number | null;
  readonly draw: () => number;
}

export const firstDark = (s: Scenario): number => s.start + s.hoursBefore * 3600;

export function devicesOf(
  s: Scenario,
  z: ScenarioZone,
  family: string,
  count: number,
): SimDevice[] {
  const t0 = firstDark(s) + z.darkAtMinute * 60;
  const rec = firstDark(s) + z.recoveryStartMinute * 60;
  const order = stream(hash(`${z.zone}|${family}|order`, s.seed));
  const ranked = Array.from({ length: count }, (_, i) => ({ i, r: order() })).sort(
    (a, b) => a.r - b.r,
  );
  const dark = new Set(ranked.slice(0, Math.floor(z.silentShare * count)).map((x) => x.i));
  return Array.from({ length: count }, (_, i) => {
    const draw = stream(hash(`${z.zone}|${family}|${String(i)}`, s.seed));
    const lat = z.lat + (draw() * 2 - 1) * z.spreadDegrees;
    const lon = z.lon + (draw() * 2 - 1) * z.spreadDegrees;
    const lag = draw() * 180;
    const back = draw() * z.recoveryMinutes * 60;
    return {
      id: `${z.zone}-${family}-${String(i)}`,
      lat,
      lon,
      darkFrom: dark.has(i) ? Math.round(t0 + lag) : null,
      darkUntil: dark.has(i) ? Math.round(rec + back) : null,
      draw,
    };
  });
}

export const isDark = (d: SimDevice, t: number): boolean =>
  d.darkFrom !== null && d.darkUntil !== null && t >= d.darkFrom && t < d.darkUntil;

/** Share of the zone dark set that is still dark at `t`: 0 before, 1 until recovery, then a ramp. */
export function darkFraction(s: Scenario, z: ScenarioZone, t: number): number {
  const t0 = firstDark(s) + z.darkAtMinute * 60;
  const rec = firstDark(s) + z.recoveryStartMinute * 60;
  if (t < t0) return 0;
  if (t < rec) return Math.min(1, (t - t0) / 180);
  return Math.max(0, 1 - (t - rec) / (z.recoveryMinutes * 60));
}
