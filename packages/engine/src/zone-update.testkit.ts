/**
 * Shared fixtures of the zone-update tests: four Families (device, level, demand, routing), a
 * state with eight earlier weeks of history for one hour of the week, and a runner. Pure data.
 */
import { hourOfWeekBaseline } from "./baseline/baseline.js";
import { slotOf } from "./baseline/slot.js";
import { uncalibratedSettings } from "./settings/uncalibrated.testkit.js";
import type { AttributionCounts, Observation } from "./types/witness.js";
import type { SlotWeek } from "./types/slot.js";
import type { ZoneUpdate } from "./zone-update.js";
import { createZoneState, updateZone } from "./zone-update.js";
import { emptyFamilyState } from "./zone/family-bin.js";
import type { UpdateArgs } from "./zone/input.js";
import type { FamilyState, ZoneEngineState, ZoneWitness } from "./zone/types.js";

// The hand examples are written at the derived threshold, so they use the factor at 1.
export const settings = uncalibratedSettings();

/** Monday 2025-04-28 10:00 UTC, the start of an hour of the week. */
export const BIN0 = 1_745_834_400;
export const ZONE = "ES";
export const RETRIEVED = BIN0 + 86_400;

const base = { sourceIds: [] as string[], maxAgeSeconds: 900 };
export const ATLAS: ZoneWitness = {
  ...base,
  family: "ripe-atlas-probes",
  block: "atlas",
  detects: true,
  feedsAttribution: false,
  creditLine: "Credit atlas",
  type: "device",
  sourceIds: ["ripe-atlas"],
};
export const IODA: ZoneWitness = {
  ...base,
  family: "ioda-active-probing",
  block: "ioda",
  detects: true,
  feedsAttribution: false,
  creditLine: "Credit ioda",
  type: "level",
  sourceIds: ["ioda"],
  signals: [{ signal: "ping", evidence: true }],
};
export const GRID: ZoneWitness = {
  ...base,
  family: "grid",
  block: "grid-operator",
  detects: true,
  feedsAttribution: true,
  creditLine: "Credit grid",
  type: "level",
  sourceIds: ["ree"],
  signals: [
    { signal: "Load", evidence: true },
    { signal: "Solar", evidence: false },
  ],
};
export const ROUTING: ZoneWitness = {
  ...base,
  family: "routing",
  block: "routing",
  detects: false,
  feedsAttribution: true,
  creditLine: "Credit routing",
  type: "routes",
  sourceIds: ["ripestat"],
};
export const WITNESSES: readonly ZoneWitness[] = [ATLAS, IODA, GRID, ROUTING];

export const COUNTS: AttributionCounts = {
  routesIntactGivenPower: 3,
  routesNotIntactGivenPower: 0,
  routesIntactGivenInternet: null,
  routesNotIntactGivenInternet: null,
  countedFrom: ["test"],
};

/** Eight earlier weeks of a level slot: medians around `centre`, raw MAD of 5 inside the slot. */
export function levelWeeks(centre: number): SlotWeek[] {
  return [0, 2, -2, 1, -1, 0, 3, -3].map((d) => ({
    c: centre + d,
    h: 5,
    silent: null,
    devicesSum: null,
  }));
}

/** Eight weeks of a device slot: 100 devices in each of 12 bins, 12 silent per week. */
export function deviceWeeks(): SlotWeek[] {
  return Array.from({ length: 8 }, () => ({ c: 1, h: null, silent: 12, devicesSum: 1200 }));
}

/** The baseline spread of `levelWeeks`, in the unit of the signal. */
export function levelSpread(centre: number): number {
  const b = hourOfWeekBaseline(levelWeeks(centre), settings);
  if (b === null) throw new Error("no baseline");
  return b.spread;
}

function seeded(family: ZoneWitness, signal: string | null, centre: number): FamilyState {
  const empty = emptyFamilyState();
  const key = String(slotOf(BIN0, 3600));
  const ring = {
    slots: { [key]: { weeks: signal === null ? deviceWeeks() : levelWeeks(centre) } },
  };
  const memory = { ...empty.memory, ...ring };
  if (signal === null) return { ...empty, memory, fleetDrift: 100 };
  const filter = { x: 0, p: (1 - Math.sqrt(0.5)) * Math.sqrt(0.5) };
  return { ...empty, signals: { [signal]: { memory, filter } } };
}

/** A state with history for the four test Families, whose first bin to score is `BIN0`. */
export function historyState(): ZoneEngineState {
  const fresh = createZoneState(ZONE, BIN0);
  const families = {
    [ATLAS.family]: seeded(ATLAS, null, 0),
    [IODA.family]: seeded(IODA, "ping", 5000),
    [GRID.family]: seeded(GRID, "Load", 1000),
    [ROUTING.family]: emptyFamilyState(),
  };
  const core = { ...fresh.core, families };
  return { ...fresh, core, window: { ...fresh.window, snapshot: core } };
}

export function deviceObs(family: string, bin: number, n: number, k: number): Observation {
  const ids = Array.from({ length: k }, (_, i) => `d${String(i).padStart(4, "0")}`);
  return { kind: "device", family, zone: ZONE, bin, n, silentDeviceIds: ids };
}

export function levelObs(
  family: string,
  signal: string,
  bin: number,
  value: number | null,
): Observation {
  return { kind: "level", family, signal, zone: ZONE, bin, value };
}

/** Run one update and return its value, or throw the typed error. */
export function run(
  prior: ZoneEngineState | null,
  bin: number,
  observations: readonly Observation[],
  more: Partial<UpdateArgs> = {},
): ZoneUpdate {
  const r = updateZone({
    zone: ZONE,
    descriptors: WITNESSES,
    observations,
    settings,
    counts: COUNTS,
    bin,
    retrievedAt: RETRIEVED,
    prior,
    ...more,
  });
  if (!r.ok) throw new Error(`update failed: ${JSON.stringify(r.error)}`);
  return r.value;
}

/** A device family with no history: its baseline is the same-day window, built bin by bin. */
export const FRESH_DEVICE: ZoneWitness = {
  ...base,
  family: "citizen-sensors",
  block: "fresh-device",
  detects: true,
  feedsAttribution: false,
  creditLine: "Credit fresh device",
  type: "device",
  sourceIds: ["sensors"],
};
/** A level family with no history: it needs its same-day window to cover half of its length. */
export const FRESH_LEVEL: ZoneWitness = {
  ...base,
  family: "ioda-bgp",
  block: "fresh-level",
  detects: true,
  feedsAttribution: false,
  creditLine: "Credit fresh level",
  type: "level",
  sourceIds: ["ioda"],
  signals: [{ signal: "bgp", evidence: true }],
};
export const FRESH_WITNESSES: readonly ZoneWitness[] = [...WITNESSES, FRESH_DEVICE, FRESH_LEVEL];

/** What a bin looks like to the test families: calm, dark, or calm with the fresh ones missing. */
export type Phase = "calm" | "dark" | "calm-no-fresh";

export function phaseObs(bin: number, phase: Phase): Observation[] {
  const dark = phase === "dark";
  const obs: Observation[] = [
    deviceObs(ATLAS.family, bin, 100, dark ? 90 : 0),
    levelObs(IODA.family, "ping", bin, 5000 + (dark ? -30 : 0) * levelSpread(1000)),
    levelObs(GRID.family, "Load", bin, 1000 + (dark ? -30 : 0) * levelSpread(1000)),
  ];
  if (phase !== "calm-no-fresh") {
    obs.push(deviceObs(FRESH_DEVICE.family, bin, 100, dark ? 90 : 0));
    obs.push(levelObs(FRESH_LEVEL.family, "bgp", bin, dark ? 100 : 500 + (bin % 7)));
  }
  return obs;
}
