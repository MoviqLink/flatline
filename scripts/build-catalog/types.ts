// The input of `buildBundle`: observations of one window in, a replay bundle out. It says nothing
// about where the observations came from (fixtures, a scenario or the network).
import type { BundleKind, VerifiedAccount } from "@flatline/catalog-types";
import type {
  AttributionCounts,
  DetectorSettings,
  HeartbeatReport,
  Observation,
  ZoneWitness,
} from "@flatline/engine";

/** One zone of the window: its witness descriptors and, per Engine_Bin, its inputs. */
export interface ZoneInput {
  readonly zone: string;
  readonly descriptors: readonly ZoneWitness[];
  /** One list per Engine_Bin, `binCount` long. */
  readonly observations: readonly (readonly Observation[])[];
  /** One list per Engine_Bin, `binCount` long. */
  readonly reports: readonly (readonly HeartbeatReport[])[];
}

/** A device position, used only to place the device in a cell; never written out. */
export interface DevicePosition {
  readonly family: string;
  readonly zone: string;
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
}

export interface BuildInput {
  readonly id: string;
  readonly kind: BundleKind;
  readonly name: string;
  /** Live readings only: ISO 8601 of the `now` the reading is built with. */
  readonly generatedAt?: string;
  readonly timeZone: string;
  readonly zoneTimeZones: Readonly<Record<string, string>>;
  /** First Engine_Bin, aligned to 300 s. */
  readonly start: number;
  /** Number of Engine_Bins of 300 s. */
  readonly binCount: number;
  /** The bundle keeps every `binStride`-th Engine_Bin. */
  readonly binStride: number;
  readonly zones: readonly ZoneInput[];
  readonly devices: readonly DevicePosition[];
  readonly settings: DetectorSettings;
  readonly counts: AttributionCounts;
  readonly creditLines: readonly string[];
  readonly account: VerifiedAccount;
  /** Registry ids of witnesses absent from this build, ascending. */
  readonly missingWitnesses: readonly string[];
  /** Owner link per registry id, for series whose raw values are not in the bundle. */
  readonly ownerUrls: Readonly<Record<string, string>>;
}

export type Built<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

export const ENGINE_BIN_SECONDS = 300;
