/**
 * Witness registry: one entry per adapter, read by the engine and the apps.
 * Credit lines are copied exactly from docs/SOURCES.md.
 * Adding a witness means appending one entry here.
 */

export interface SignalEntry {
  readonly signal: string;
  readonly family: string;
}

export interface RegistryEntry {
  readonly id:
    "ripe-atlas" | "ioda" | "ripestat" | "sensor-community" | "wspr" | "energy-charts" | "ree";
  readonly kind: "device" | "level" | "heartbeat";
  /** Non-empty. */
  readonly signals: readonly SignalEntry[];
  readonly creditLine: string;
  readonly maxAgeSeconds: number;
  readonly storable: boolean;
}

/** Family shared by every signal that reads BGP routing data. */
const ROUTING_FAMILY = "routing";

export const WITNESS_REGISTRY: readonly RegistryEntry[] = [
  {
    id: "ripe-atlas",
    kind: "device",
    signals: [{ signal: "ripe-atlas", family: "ripe-atlas-probes" }],
    creditLine: "Data: RIPE Atlas (RIPE NCC)",
    maxAgeSeconds: 900,
    storable: true,
  },
  {
    id: "ioda",
    kind: "level",
    signals: [
      { signal: "ping-slash24", family: "ioda-active-probing" },
      { signal: "bgp", family: ROUTING_FAMILY },
      { signal: "merit-nt", family: "ioda-telescope" },
      { signal: "gtr", family: "ioda-search-traffic" },
      { signal: "gtr-norm", family: "ioda-search-traffic" },
    ],
    creditLine: "Data: IODA, Georgia Institute of Technology",
    maxAgeSeconds: 3600,
    storable: false,
  },
  {
    id: "ripestat",
    kind: "level",
    signals: [
      { signal: "v4_prefixes_ris", family: ROUTING_FAMILY },
      { signal: "v6_prefixes_ris", family: ROUTING_FAMILY },
      { signal: "asns_ris", family: ROUTING_FAMILY },
    ],
    creditLine: "Data: RIPEstat (RIPE NCC)",
    maxAgeSeconds: 21600,
    storable: false,
  },
  {
    id: "sensor-community",
    kind: "heartbeat",
    signals: [{ signal: "sensor-community", family: "citizen-sensors" }],
    creditLine: "Data: Sensor.Community (DbCL 1.0 / ODbL)",
    maxAgeSeconds: 900,
    storable: true,
  },
  {
    id: "wspr",
    kind: "heartbeat",
    signals: [{ signal: "wspr", family: "radio" }],
    creditLine: "Data: wspr.live, from WSPRnet reports",
    maxAgeSeconds: 900,
    storable: true,
  },
  {
    id: "energy-charts",
    kind: "level",
    signals: [
      { signal: "Hydro pumped storage consumption", family: "grid" },
      { signal: "Cross border electricity trading", family: "grid" },
      { signal: "Nuclear", family: "grid" },
      { signal: "Hydro Run-of-River", family: "grid" },
      { signal: "Biomass", family: "grid" },
      { signal: "Fossil hard coal", family: "grid" },
      { signal: "Fossil oil", family: "grid" },
      { signal: "Fossil gas", family: "grid" },
      { signal: "Hydro water reservoir", family: "grid" },
      { signal: "Hydro pumped storage", family: "grid" },
      { signal: "Others", family: "grid" },
      { signal: "Other renewables", family: "grid" },
      { signal: "Waste", family: "grid" },
      { signal: "Wind onshore", family: "grid" },
      { signal: "Solar", family: "grid" },
      { signal: "Load", family: "grid" },
      { signal: "Residual load", family: "grid" },
      { signal: "Renewable share of load", family: "grid" },
      { signal: "Renewable share of generation", family: "grid" },
      { signal: "frequency", family: "grid" },
    ],
    creditLine: "Data: energy-charts.info",
    maxAgeSeconds: 1800,
    storable: true,
  },
  {
    id: "ree",
    kind: "level",
    signals: [
      { signal: "real", family: "grid" },
      { signal: "forecast", family: "grid" },
      { signal: "scheduled", family: "grid" },
    ],
    creditLine: "Source: Red Eléctrica de España. Last updated <date>",
    maxAgeSeconds: 900,
    storable: true,
  },
] as const;

/** Registry entry for an adapter id, or `undefined` when unknown. */
export function findEntry(adapterId: string): RegistryEntry | undefined {
  return WITNESS_REGISTRY.find((entry) => entry.id === adapterId);
}

/**
 * Signal entry for an adapter and signal name. Returns `undefined` for an
 * unknown adapter or signal, never a default Family.
 */
export function lookupSignal(adapterId: string, signal: string): SignalEntry | undefined {
  return findEntry(adapterId)?.signals.find((s) => s.signal === signal);
}
