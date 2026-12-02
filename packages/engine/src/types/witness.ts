import type { BlockId, FamilyId, Zone } from "./zone.js";

/** Start of a time bin, UTC epoch seconds, divisible by 300. */
export type Bin = number;

export interface WitnessDescriptor {
  readonly family: FamilyId;
  readonly block: BlockId;
  readonly detects: boolean;
  readonly feedsAttribution: boolean;
  /** Ascending. */
  readonly sourceIds: readonly string[];
  readonly maxAgeSeconds: number;
  readonly creditLine: string;
}

export interface DeviceObservation {
  readonly kind: "device";
  readonly family: FamilyId;
  readonly zone: Zone;
  readonly bin: Bin;
  /** Devices expected. */
  readonly n: number;
  /** Distinct ids, so that a device counts once. */
  readonly silentDeviceIds: readonly string[];
}

export interface HeartbeatReport {
  readonly family: FamilyId;
  readonly zone: Zone;
  readonly deviceId: string;
  /** Key of the cadence floor. */
  readonly source: string;
  /** Report time, UTC epoch seconds. */
  readonly t: number;
}

export interface LevelObservation {
  readonly kind: "level";
  readonly family: FamilyId;
  /** For example "real" or "Load". */
  readonly signal: string;
  readonly zone: Zone;
  readonly bin: Bin;
  /** null = the source did not publish a value. Never zero. */
  readonly value: number | null;
}

export interface RoutesObservation {
  readonly kind: "routes";
  /** "routing". */
  readonly family: FamilyId;
  readonly zone: Zone;
  readonly bin: Bin;
  /** Latest min(post) / median(pre). */
  readonly ratio: number | null;
}

export type Observation = DeviceObservation | LevelObservation | RoutesObservation;

/** Counts read by code from reference/ or fixtures/ (Requirement 19.11). */
export interface AttributionCounts {
  readonly routesIntactGivenPower: number;
  readonly routesNotIntactGivenPower: number;
  /** null = no reference case. */
  readonly routesIntactGivenInternet: number | null;
  readonly routesNotIntactGivenInternet: number | null;
  /** File names. */
  readonly countedFrom: readonly string[];
}
