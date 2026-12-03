// Seeded generator: the scenario in, synthetic observations in the adapters common shape out, for
// the same engine with the same settings. Pure: no file, no clock, no Math.random.
import type { HeartbeatReport, Observation } from "@flatline/engine";
import { descriptorFor } from "../validate/detector-descriptors.ts";
import { hash, stream } from "./prng.ts";
import { scenarioProblem } from "./scenario-types.ts";
import type { Scenario, ScenarioZone } from "./scenario-types.ts";
import { darkFraction, devicesOf, isDark } from "./simulate-devices.ts";
import type { SimDevice } from "./simulate-devices.ts";
import type { Built, DevicePosition, ZoneInput } from "./types.ts";
import { ENGINE_BIN_SECONDS as BIN } from "./types.ts";

export interface Simulated {
  readonly start: number;
  readonly binCount: number;
  readonly zones: readonly ZoneInput[];
  readonly devices: readonly DevicePosition[];
}

function probes(
  s: Scenario,
  z: ScenarioZone,
  devs: readonly SimDevice[],
  bins: number,
): Observation[][] {
  const p = s.families["ripe-atlas-probes"];
  const down = devs.map(() => false);
  return Array.from({ length: bins }, (_, i) => {
    const bin = s.start + i * BIN;
    const silent: string[] = [];
    devs.forEach((d, j) => {
      const r = d.draw();
      down[j] = down[j] === true ? r >= p.upPerBin : r < p.downPerBin;
      if (down[j] === true || isDark(d, bin) || isDark(d, bin + BIN - 1)) silent.push(d.id);
    });
    const o: Observation = {
      kind: "device",
      family: "ripe-atlas-probes",
      zone: z.zone,
      bin,
      n: devs.length,
      silentDeviceIds: silent.sort(),
    };
    return [o];
  });
}

function heartbeats(
  s: Scenario,
  z: ScenarioZone,
  family: "citizen-sensors" | "radio",
  source: string,
  devs: readonly SimDevice[],
  into: HeartbeatReport[][],
): void {
  const f = s.families[family];
  const end = s.start + into.length * BIN;
  for (const d of devs) {
    let t = s.start + Math.floor(d.draw() * f.intervalSeconds);
    for (; t < end; t += f.intervalSeconds) {
      const jitter = family === "radio" ? 0 : Math.round(d.draw() * 6 - 3);
      if (d.draw() < f.missShare || isDark(d, t)) continue;
      const at = Math.min(end - 1, Math.max(s.start, t + jitter));
      into[Math.floor((at - s.start) / BIN)]?.push({
        family,
        zone: z.zone,
        deviceId: d.id,
        source,
        t: at,
      });
    }
  }
  for (const list of into) list.sort((a, b) => a.t - b.t || (a.deviceId < b.deviceId ? -1 : 1));
}

function demand(s: Scenario, z: ScenarioZone, bins: number, into: Observation[][]): void {
  if (z.demandMW === null) return;
  const g = s.families.grid;
  const noise = stream(hash(`${z.zone}|grid`, s.seed));
  for (let i = 0; i < bins; i++) {
    const bin = s.start + i * BIN;
    const hour = ((bin / 3600) % 24) + z.lon / 15;
    const shape = 1 + 0.1 * Math.sin((2 * Math.PI * (hour - 8)) / 24);
    const drop = z.internetOnly
      ? 0
      : g.dropPerSilentShare * z.silentShare * darkFraction(s, z, bin + BIN / 2);
    const value = z.demandMW * shape * (1 - drop) * (1 + (noise() * 2 - 1) * g.noiseShare);
    into[i]?.push({
      kind: "level",
      family: "grid",
      signal: g.signal,
      zone: z.zone,
      bin,
      value: Math.round(value),
    });
  }
}

export function simulate(
  s: Scenario,
  probeCounts: Readonly<Record<string, number>>,
): Built<Simulated> {
  const problem = scenarioProblem(s);
  if (problem !== null) return { ok: false, error: `scenario: ${problem}` };
  const binCount = ((s.hoursBefore + s.hoursAfter) * 3600) / BIN;
  const zones: ZoneInput[] = [];
  const devices: DevicePosition[] = [];
  for (const z of [...s.zones].sort((a, b) => (a.zone < b.zone ? -1 : 1))) {
    const obs: Observation[][] = Array.from({ length: binCount }, () => []);
    const reps: HeartbeatReport[][] = Array.from({ length: binCount }, () => []);
    const fams = {
      "ripe-atlas-probes": devicesOf(
        s,
        z,
        "ripe-atlas-probes",
        probeCounts[z.zone] ?? z.devices["ripe-atlas-probes"],
      ),
      "citizen-sensors": devicesOf(s, z, "citizen-sensors", z.devices["citizen-sensors"]),
      radio: devicesOf(s, z, "radio", z.devices.radio),
    };
    if (fams["ripe-atlas-probes"].length > 0) {
      probes(s, z, fams["ripe-atlas-probes"], binCount).forEach((o, i) => obs[i]?.push(...o));
    }
    heartbeats(s, z, "citizen-sensors", "sensor-community", fams["citizen-sensors"], reps);
    heartbeats(s, z, "radio", "wspr", fams.radio, reps);
    demand(s, z, binCount, obs);
    for (const [family, list] of Object.entries(fams)) {
      for (const d of list)
        devices.push({ family, zone: z.zone, id: d.id, lat: d.lat, lon: d.lon });
    }
    const ids = [
      "ripe-atlas",
      "sensor-community",
      "wspr",
      ...(z.demandMW === null ? [] : ["energy-charts" as const]),
    ] as const;
    const families = [
      "ripe-atlas-probes",
      "citizen-sensors",
      "radio",
      ...(z.demandMW === null ? [] : ["grid" as const]),
    ] as const;
    const descriptors = families.flatMap((f) => {
      const d = descriptorFor(f, [...ids]);
      return d === null || (f === "ripe-atlas-probes" && fams[f].length === 0) ? [] : [d];
    });
    zones.push({ zone: z.zone, descriptors, observations: obs, reports: reps });
  }
  return { ok: true, value: { start: s.start, binCount, zones, devices } };
}
