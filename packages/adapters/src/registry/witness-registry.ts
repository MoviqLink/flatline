/**
 * Witness registry: one entry per adapter, read by the engine and the apps.
 * Credit lines are copied exactly from docs/SOURCES.md.
 * Adding a witness means appending one entry here.
 */

/** The nine Families. A signal can only name one of these. */
export type FamilyId =
  | "ripe-atlas-probes"
  | "ioda-active-probing"
  | "ioda-telescope"
  | "ioda-search-traffic"
  | "routing"
  | "citizen-sensors"
  | "radio"
  | "grid"
  | "grid-frequency";

/** The Blocks of correlated measurement errors. */
export type BlockId =
  "atlas" | "ioda" | "routing" | "citizen-sensors" | "radio" | "grid-operator" | "grid-frequency";

/**
 * Plain declaration of one Family. `block`, `detects` and `feedsAttribution`
 * are mandatory: a Family without a Block does not compile and is never a
 * Block of its own. `baselineSlot` is in seconds; absent means 3600.
 */
export interface FamilyDeclaration {
  readonly block: BlockId;
  readonly detects: boolean;
  readonly feedsAttribution: boolean;
  readonly baselineSlot?: number;
}

export interface SignalEntry {
  readonly signal: string;
  readonly family: FamilyId;
  /** True only for the demand series that give evidence: `Load` and `real`. */
  readonly evidence: boolean;
  /** Frequency series only: ISO 3166-1 alpha-2 Zones of its synchronous area. */
  readonly servesZones?: readonly string[];
}

export interface RegistryEntry {
  readonly id:
    | "ripe-atlas"
    | "ioda"
    | "ripestat"
    | "sensor-community"
    | "wspr"
    | "energy-charts"
    | "ree"
    | "rte"
    | "elexon";
  readonly kind: "device" | "level" | "heartbeat";
  /** Non-empty. */
  readonly signals: readonly SignalEntry[];
  readonly creditLine: string;
  readonly maxAgeSeconds: number;
  readonly storable: boolean;
}

/** The nine Families with their Block, detects and feeds-attribution markers. */
export const FAMILY_DECLARATIONS: Readonly<Record<FamilyId, FamilyDeclaration>> = {
  "ripe-atlas-probes": { block: "atlas", detects: true, feedsAttribution: false },
  "ioda-active-probing": { block: "ioda", detects: true, feedsAttribution: false },
  "ioda-telescope": { block: "ioda", detects: true, feedsAttribution: false },
  "ioda-search-traffic": { block: "ioda", detects: true, feedsAttribution: false },
  routing: { block: "routing", detects: false, feedsAttribution: true },
  "citizen-sensors": { block: "citizen-sensors", detects: true, feedsAttribution: false },
  radio: { block: "radio", detects: true, feedsAttribution: false, baselineSlot: 300 },
  grid: { block: "grid-operator", detects: true, feedsAttribution: true },
  "grid-frequency": { block: "grid-frequency", detects: false, feedsAttribution: true },
};

/**
 * Zones of the Continental Europe synchronous area, served by the energy-charts
 * `frequency` series. A Zone not listed gets no frequency evidence.
 */
const CONTINENTAL_EUROPE_ZONES: readonly string[] = [
  ...["AL", "AT", "BA", "BE", "BG", "CH", "CZ", "DE", "ES", "FR", "GR", "HR", "HU"],
  ...["IT", "LU", "ME", "MK", "NL", "PL", "PT", "RO", "RS", "SI", "SK"],
];

/** Family shared by every signal that reads BGP routing data. */
const ROUTING_FAMILY = "routing";

export const WITNESS_REGISTRY: readonly RegistryEntry[] = [
  {
    id: "ripe-atlas",
    kind: "device",
    signals: [{ signal: "ripe-atlas", family: "ripe-atlas-probes", evidence: false }],
    creditLine: "Data: RIPE Atlas (RIPE NCC)",
    maxAgeSeconds: 900,
    storable: true,
  },
  {
    id: "ioda",
    kind: "level",
    signals: [
      { signal: "ping-slash24", family: "ioda-active-probing", evidence: false },
      { signal: "bgp", family: ROUTING_FAMILY, evidence: false },
      { signal: "merit-nt", family: "ioda-telescope", evidence: false },
      { signal: "gtr", family: "ioda-search-traffic", evidence: false },
      { signal: "gtr-norm", family: "ioda-search-traffic", evidence: false },
    ],
    creditLine: "Data: IODA, Georgia Institute of Technology",
    maxAgeSeconds: 3600,
    storable: false,
  },
  {
    id: "ripestat",
    kind: "level",
    signals: [
      { signal: "v4_prefixes_ris", family: ROUTING_FAMILY, evidence: false },
      { signal: "v6_prefixes_ris", family: ROUTING_FAMILY, evidence: false },
      { signal: "asns_ris", family: ROUTING_FAMILY, evidence: false },
    ],
    creditLine: "Data: RIPEstat (RIPE NCC)",
    maxAgeSeconds: 21600,
    storable: false,
  },
  {
    id: "sensor-community",
    kind: "heartbeat",
    signals: [{ signal: "sensor-community", family: "citizen-sensors", evidence: false }],
    creditLine: "Data: Sensor.Community (DbCL 1.0 / ODbL)",
    maxAgeSeconds: 900,
    storable: true,
  },
  {
    id: "wspr",
    kind: "heartbeat",
    signals: [{ signal: "wspr", family: "radio", evidence: false }],
    creditLine: "Data: wspr.live, from WSPRnet reports",
    maxAgeSeconds: 900,
    storable: true,
  },
  {
    id: "energy-charts",
    kind: "level",
    signals: [
      { signal: "Hydro pumped storage consumption", family: "grid", evidence: false },
      { signal: "Cross border electricity trading", family: "grid", evidence: false },
      { signal: "Nuclear", family: "grid", evidence: false },
      { signal: "Hydro Run-of-River", family: "grid", evidence: false },
      { signal: "Biomass", family: "grid", evidence: false },
      { signal: "Fossil brown coal / lignite", family: "grid", evidence: false },
      { signal: "Fossil hard coal", family: "grid", evidence: false },
      { signal: "Fossil oil", family: "grid", evidence: false },
      { signal: "Fossil gas", family: "grid", evidence: false },
      { signal: "Hydro water reservoir", family: "grid", evidence: false },
      { signal: "Hydro pumped storage", family: "grid", evidence: false },
      { signal: "Others", family: "grid", evidence: false },
      { signal: "Other renewables", family: "grid", evidence: false },
      { signal: "Waste", family: "grid", evidence: false },
      { signal: "Wind offshore", family: "grid", evidence: false },
      { signal: "Wind onshore", family: "grid", evidence: false },
      { signal: "Solar", family: "grid", evidence: false },
      { signal: "Load", family: "grid", evidence: true },
      { signal: "Residual load", family: "grid", evidence: false },
      { signal: "Renewable share of load", family: "grid", evidence: false },
      { signal: "Renewable share of generation", family: "grid", evidence: false },
      {
        signal: "frequency",
        family: "grid-frequency",
        evidence: false,
        servesZones: CONTINENTAL_EUROPE_ZONES,
      },
    ],
    creditLine: "Data: energy-charts.info",
    maxAgeSeconds: 1800,
    storable: true,
  },
  {
    id: "ree",
    kind: "level",
    signals: [
      { signal: "real", family: "grid", evidence: true },
      { signal: "forecast", family: "grid", evidence: false },
      { signal: "scheduled", family: "grid", evidence: false },
    ],
    creditLine: "Source: Red Eléctrica de España. Last updated <date>",
    maxAgeSeconds: 900,
    storable: true,
  },
  {
    // France, from the operator through ODRE: demand and generation every 15 minutes, published
    // some 15 to 30 minutes after the time they describe.
    id: "rte",
    kind: "level",
    signals: [{ signal: "Load", family: "grid", evidence: true }],
    creditLine: "Source: RTE, ODRE. Last updated <date>",
    maxAgeSeconds: 2700,
    storable: true,
  },
  {
    // Great Britain, from Elexon: demand and generation every 5 minutes.
    id: "elexon",
    kind: "level",
    signals: [{ signal: "Load", family: "grid", evidence: true }],
    creditLine: "Contains BMRS data © Elexon Limited copyright and database right <year>",
    maxAgeSeconds: 1800,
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
