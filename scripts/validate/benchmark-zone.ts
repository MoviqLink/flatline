// The reference benchmark input of Requirement 1.6: one zone with all nine Families, radio with
// 5-minute slots, and eight earlier weeks of history in every slot. Plain data and a generator of
// bins; nothing here reads a clock or a file, and the noise is a fixed linear congruential series,
// so two runs see the same input.
import { BIN_SECONDS, createZoneState, slotsPerWeek } from "@flatline/engine";
import type {
  AttributionCounts,
  FamilyState,
  HeartbeatReport,
  Observation,
  SlotWeek,
  ZoneEngineState,
  ZoneWitness,
} from "@flatline/engine";

export const ZONE = "ES";
/** Monday 2025-04-28 10:00 UTC. */
export const FIRST_BIN = 1_745_834_400;
const SENSORS = 100;
const RECEIVERS = 60;
const PROBES = 150;

const base = { maxAgeSeconds: 3600, sourceIds: ["source"], creditLine: "Credit" };
const level = (
  family: string,
  block: string,
  signals: string[],
  more: Partial<ZoneWitness> = {},
): ZoneWitness => ({
  ...base,
  family,
  block,
  detects: true,
  feedsAttribution: false,
  type: "level",
  signals: signals.map((signal) => ({ signal, evidence: true })),
  ...more,
});

export const DESCRIPTORS: readonly ZoneWitness[] = [
  {
    ...base,
    family: "ripe-atlas-probes",
    block: "atlas",
    detects: true,
    feedsAttribution: false,
    type: "device",
  },
  level("ioda-active-probing", "ioda", ["ping-slash24"]),
  level("ioda-telescope", "ioda", ["merit-nt"]),
  level("ioda-search-traffic", "ioda", ["gtr"]),
  {
    ...base,
    family: "routing",
    block: "routing",
    detects: false,
    feedsAttribution: true,
    type: "routes",
  },
  {
    ...base,
    family: "citizen-sensors",
    block: "citizen-sensors",
    detects: true,
    feedsAttribution: false,
    type: "heartbeat",
  },
  {
    ...base,
    family: "radio",
    block: "radio",
    detects: true,
    feedsAttribution: false,
    type: "heartbeat",
    baselineSlot: 300,
  },
  level("grid", "grid-operator", ["Load", "real"], { feedsAttribution: true }),
  {
    ...level("grid-frequency", "grid-frequency", [], { detects: false, feedsAttribution: true }),
    signals: [{ signal: "frequency", evidence: true, twoSided: true }],
    servedZones: [ZONE],
  },
];

export const COUNTS: AttributionCounts = {
  routesIntactGivenPower: 3,
  routesNotIntactGivenPower: 0,
  routesIntactGivenInternet: null,
  routesNotIntactGivenInternet: null,
  countedFrom: ["benchmark"],
};

const WEEKS = 8;
const levelWeeks = (centre: number, h: number): SlotWeek[] =>
  Array.from({ length: WEEKS }, (_, w) => ({
    c: centre + ((w % 3) - 1) * h * 0.4,
    h,
    silent: null,
    devicesSum: null,
  }));
const deviceWeeks = (drift: number, bins: number, silentPerBin: number): SlotWeek[] =>
  Array.from({ length: WEEKS }, () => ({
    c: 1,
    h: null,
    silent: silentPerBin * bins,
    devicesSum: bins === 1 ? drift : drift * bins,
  }));

/** A ring for every slot of the week, so every bin of the run finds eight weeks. */
function rings(slotSeconds: number, weeks: SlotWeek[]): FamilyState["memory"]["slots"] {
  const out: Record<string, { weeks: SlotWeek[] }> = {};
  for (let s = 0; s < slotsPerWeek(slotSeconds); s += 1) out[String(s)] = { weeks };
  return out;
}

function family(over: Partial<FamilyState>): FamilyState {
  return {
    memory: { slots: {}, sameDayWindow: [], pending: null },
    signals: {},
    fleetDrift: null,
    darkShareWindow: [],
    cusum: 0,
    cusumLastZeroBin: null,
    gapRings: {},
    newestAt: FIRST_BIN - BIN_SECONDS,
    lastRatio: 1,
    ...over,
  };
}

const CENTRES: Record<string, [string, number, number]> = {
  "ioda-active-probing": ["ping-slash24", 5000, 40],
  "ioda-telescope": ["merit-nt", 2000, 25],
  "ioda-search-traffic": ["gtr", 800, 15],
};

/** The history of the nine Families: eight weeks in every slot, all quiet. */
export function historyState(): ZoneEngineState {
  const filter = { x: 0, p: 0.2071067811865476 };
  const sig = (centre: number, h: number) => ({
    memory: { slots: rings(3600, levelWeeks(centre, h)), sameDayWindow: [], pending: null },
    filter,
  });
  const devices = (n: number, cadence: number, last: number) =>
    Object.fromEntries(
      Array.from({ length: n }, (_, i) => [
        `${String(i).padStart(3, "0")}`,
        {
          last: last - (i % 5),
          gaps: Array(8).fill(cadence) as number[],
          source: cadence === 150 ? "sensor-community" : "wspr",
        },
      ]),
    );
  const families: Record<string, FamilyState> = {
    "ripe-atlas-probes": family({
      fleetDrift: PROBES,
      memory: { slots: rings(3600, deviceWeeks(PROBES, 12, 3)), sameDayWindow: [], pending: null },
    }),
    routing: family({}),
    "citizen-sensors": family({
      fleetDrift: SENSORS,
      gapRings: devices(SENSORS, 150, FIRST_BIN - 100),
      memory: { slots: rings(3600, deviceWeeks(SENSORS, 12, 4)), sameDayWindow: [], pending: null },
    }),
    radio: family({
      fleetDrift: RECEIVERS,
      gapRings: devices(RECEIVERS, 120, FIRST_BIN - 100),
      memory: { slots: rings(300, deviceWeeks(RECEIVERS, 1, 3)), sameDayWindow: [], pending: null },
    }),
    grid: family({ signals: { Load: sig(30_000, 400), real: sig(29_800, 400) } }),
    "grid-frequency": family({ signals: { frequency: sig(0, 0.02) } }),
  };
  for (const [id, [signal, centre, h]] of Object.entries(CENTRES)) {
    families[id] = family({ signals: { [signal]: sig(centre, h) } });
  }
  const fresh = createZoneState(ZONE, FIRST_BIN);
  const core = { ...fresh.core, families };
  return { ...fresh, core, window: { ...fresh.window, snapshot: core } };
}

/** The observations and heartbeat reports of the bin with index `i`, all quiet. */
export function quietBin(i: number): { observations: Observation[]; reports: HeartbeatReport[] } {
  const bin = FIRST_BIN + i * BIN_SECONDS;
  let seed = (i + 1) * 2_654_435_761;
  const noise = (): number => {
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
    return seed / 2 ** 32 - 0.5;
  };
  const observations: Observation[] = [
    {
      kind: "device",
      family: "ripe-atlas-probes",
      zone: ZONE,
      bin,
      n: PROBES,
      silentDeviceIds: ["a", "b", "c"],
    },
    { kind: "routes", family: "routing", zone: ZONE, bin, ratio: 1 },
  ];
  const levelRows: [string, string, number, number][] = [
    ...Object.entries(CENTRES).map(
      ([f, [s, c, h]]) => [f, s, c, h] as [string, string, number, number],
    ),
    ["grid", "Load", 30_000, 400],
    ["grid", "real", 29_800, 400],
    ["grid-frequency", "frequency", 0, 0.02],
  ];
  for (const [f, signal, centre, h] of levelRows) {
    observations.push({
      kind: "level",
      family: f,
      signal,
      zone: ZONE,
      bin,
      value: centre + noise() * h,
    });
  }
  const reports: HeartbeatReport[] = [];
  const emit = (f: string, source: string, n: number, cadence: number): void => {
    for (let d = 0; d < n; d += 1) {
      for (let t = bin - (bin % cadence) + (d % cadence); t < bin + BIN_SECONDS; t += cadence) {
        if (t >= bin)
          reports.push({ family: f, zone: ZONE, deviceId: String(d).padStart(3, "0"), source, t });
      }
    }
  };
  emit("citizen-sensors", "sensor-community", SENSORS, 150);
  emit("radio", "wspr", RECEIVERS, 120);
  return { observations, reports };
}
