// Device positions from the fixture archives, as the adapters give them: probes at the archive
// position, sensors at their own, WSPR receivers at the centre of the 4-character locator. Only
// used to place a device in a 100 km cell; never written out. No position is estimated.
import { parseProbeArchive, parseSensorArchive, parseWsprArchive } from "@flatline/adapters";
import type { DeviceRecord } from "@flatline/adapters";
import type { EventFixtures, FixtureFile, FixtureFs } from "../validate/fixture-discovery.ts";
import type { DevicePosition } from "./types.ts";

function read(fs: FixtureFs, f: FixtureFile): unknown {
  return f.present ? fs.readJson(f.path) : undefined;
}

function place(family: string, zones: ReadonlySet<string>, list: readonly DeviceRecord[]) {
  const out: DevicePosition[] = [];
  for (const d of list) {
    if (!zones.has(d.zone) || d.lat === null || d.lon === null) continue;
    out.push({ family, zone: d.zone, id: d.deviceId, lat: d.lat, lon: d.lon });
  }
  return out;
}

export function devicePositions(
  fs: FixtureFs,
  ev: EventFixtures,
  zones: ReadonlySet<string>,
): DevicePosition[] {
  const out: DevicePosition[] = [];
  if (ev.ripeAtlas.probes.present) {
    const a = parseProbeArchive(read(fs, ev.ripeAtlas.probes));
    if (a.ok) {
      for (const p of a.witness.populations)
        out.push(...place("ripe-atlas-probes", zones, p.devices));
    }
  }
  const s = ev.sensorCommunity;
  if (s.sensors.present && s.reports.present) {
    const w = parseSensorArchive(read(fs, s.sensors), read(fs, s.reports));
    if (w.ok) out.push(...place("citizen-sensors", zones, w.witness.devices));
  }
  const r = ev.wspr;
  if (r.receivers.present && r.reports.present) {
    const w = parseWsprArchive(read(fs, r.receivers), read(fs, r.reports));
    if (w.ok) out.push(...place("radio", zones, w.witness.devices));
  }
  return out;
}
