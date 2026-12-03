// TEST SUPPORT. Small hand-made inputs for buildBundle: no fixture, no file.
import type { HeartbeatReport, Observation } from "@flatline/engine";
import { descriptorsFor } from "../validate/detector-descriptors.ts";
import { committedSettings } from "../validate/detector-inputs.ts";
import type { BuildInput, DevicePosition, ZoneInput } from "./types.ts";

export const START = 1_745_800_200;
const settings = committedSettings();

export interface Shape {
  readonly bins: number;
  readonly probes: number;
  /** Bin index from which `dark` probes are silent. */
  readonly darkFrom: number;
  readonly dark: number;
  readonly sensors: number;
}

function zoneInput(zone: string, s: Shape): ZoneInput {
  const ids = Array.from({ length: s.probes }, (_, i) => `${zone}-p${String(i)}`);
  const observations: Observation[][] = Array.from({ length: s.bins }, (_, i) => [
    {
      kind: "device",
      family: "ripe-atlas-probes",
      zone,
      bin: START + i * 300,
      n: s.probes,
      silentDeviceIds: i >= s.darkFrom ? ids.slice(0, s.dark) : [],
    },
  ]);
  const reports: HeartbeatReport[][] = Array.from({ length: s.bins }, (_, i) =>
    Array.from({ length: s.sensors }, (_, j) => ({
      family: "citizen-sensors",
      zone,
      deviceId: `${zone}-s${String(j)}`,
      source: "sensor-community",
      t: START + i * 300 + 10 + j,
    })).filter((_, j) => i < s.darkFrom || j % 2 === 0),
  );
  return {
    zone,
    descriptors: descriptorsFor(["ripe-atlas", "sensor-community"]),
    observations,
    reports,
  };
}

function devices(zone: string, s: Shape, lat: number): DevicePosition[] {
  return [
    ...Array.from({ length: s.probes }, (_, i) => ({
      family: "ripe-atlas-probes",
      zone,
      id: `${zone}-p${String(i)}`,
      lat: lat + (i % 3) * 0.7,
      lon: -3 + (i % 5) * 0.9,
    })),
    ...Array.from({ length: s.sensors }, (_, j) => ({
      family: "citizen-sensors",
      zone,
      id: `${zone}-s${String(j)}`,
      lat: lat + 0.25,
      lon: -2.5 + j * 0.3,
    })),
  ];
}

export function makeInput(s: Shape, extra: Partial<BuildInput> = {}): BuildInput {
  const empty: ZoneInput = {
    zone: "AD",
    descriptors: [],
    observations: Array.from({ length: s.bins }, () => []),
    reports: Array.from({ length: s.bins }, () => []),
  };
  return {
    id: "test",
    kind: "recorded",
    name: "Iberian Peninsula, 28 April 2025",
    timeZone: "Europe/Madrid",
    zoneTimeZones: { ES: "Europe/Madrid", PT: "Europe/Lisbon", AD: "Europe/Andorra" },
    start: START,
    binCount: s.bins,
    binStride: 1,
    zones: [zoneInput("ES", s), zoneInput("PT", s), empty],
    devices: [...devices("ES", s, 40.1), ...devices("PT", s, 38.6)],
    settings,
    counts: {
      routesIntactGivenPower: 0,
      routesNotIntactGivenPower: 0,
      routesIntactGivenInternet: null,
      routesNotIntactGivenInternet: null,
      countedFrom: [],
    },
    creditLines: ["Data: RIPE Atlas (RIPE NCC)"],
    account: {
      verdict: "no-precise-source",
      sourceGrade: null,
      sourceUrl: null,
      quote: null,
      localTime: null,
      verifiedOnsetUtc: null,
      assumedOnsetUtc: "2025-04-28T10:33:00Z",
    },
    missingWitnesses: [],
    ownerUrls: {
      "ripe-atlas": "https://atlas.ripe.net",
      "sensor-community": "https://sensor.community",
    },
    ...extra,
  };
}
