// The shape of `api/v1/state.json`: the live reading, digested for a control panel.
// Every figure is a Fact: value, unit, source, observation time, certainty.
import type { Bin, Fact, Zone } from "./types.js";

export type StateLevel = "none" | "watch" | "confirmed" | "no_reading";
export type StateKindName = "electrical" | "internet_disruption" | "undetermined";

export interface StateKind {
  readonly value: StateKindName;
  /** "power" for electrical, "network" for internet disruption. */
  readonly label: "power" | "network" | "undetermined";
  readonly statistic: number;
  readonly lowerThreshold: number;
  readonly upperThreshold: number;
}

export interface StateZone {
  readonly name: string;
  readonly level: StateLevel;
  /** The last bin of the reading. */
  readonly bin: Bin;
  readonly probability: Fact | null;
  readonly kind: StateKind | null;
  readonly darkShare: Fact | null;
  readonly darkShareInterval: { readonly lower: Fact | null; readonly upper: Fact } | null;
  /** First bin of the current level; null at level none or without a reading. */
  readonly since: Bin | null;
  readonly recovering: boolean;
  readonly supportingBlocks: readonly string[];
  readonly missingWitnesses: readonly string[];
  readonly note: string | null;
  readonly line: string | null;
  readonly lineShort: string | null;
}

export interface GridZone {
  readonly operatorFeed: true;
  readonly family: string;
  readonly demand: Fact;
  /** The baseline the engine holds for the latest demand; null where it has none. */
  readonly reference: Fact | null;
  readonly baseline: { readonly kind: string; readonly weeks: number } | null;
  readonly ratio: Fact | null;
  /** The last eight hours, one point per bin; null where the source did not publish. */
  readonly series: readonly { readonly t: Bin; readonly value: number | null }[];
}

export interface NoGridFeed {
  readonly operatorFeed: false;
  readonly note: string;
}

export interface DeviceCount {
  readonly reported: Fact;
  readonly expected: Fact;
}

export interface DeviceFamily {
  readonly label: string;
  readonly worldwide: DeviceCount | null;
  readonly byZone: Readonly<Record<Zone, DeviceCount>>;
  /** Reporting share per zone for the last eight hours, one value per bin, null where unknown. */
  readonly shareByZone: Readonly<Record<Zone, readonly (number | null)[]>>;
  readonly note: string | null;
}

export interface SourceStatus {
  readonly lastObservationAt: Bin | null;
  readonly answered: boolean;
  readonly creditLine: string;
  readonly note: string | null;
}

export interface StateReading {
  readonly generatedAt: string;
  readonly window: { readonly start: Bin; readonly end: Bin; readonly binSeconds: number };
  readonly staleAfterSeconds: number;
  readonly zonesWatched: number;
  readonly zonesByLevel: {
    readonly none: number;
    readonly watch: number;
    readonly confirmed: number;
  };
  readonly zonesNoReading: number;
}

export interface StateFile {
  readonly reading: StateReading;
  readonly zones: Readonly<Record<Zone, StateZone>>;
  readonly grid: Readonly<Record<Zone, GridZone | NoGridFeed>>;
  readonly devices: Readonly<Record<string, DeviceFamily>>;
  readonly sources: Readonly<Record<string, SourceStatus>>;
}

export const STATE_STALE_SECONDS = 45 * 60;
