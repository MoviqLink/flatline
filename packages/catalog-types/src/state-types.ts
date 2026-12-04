// The shape of `api/v1/state.json`: the live reading, digested for a control panel.
// Every figure is a Fact: value, unit, source, observation time, certainty.
import type { DistributorReport } from "./distributor-outages.js";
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

import type { PowerCheck } from "./power-check.js";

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
  readonly powerCheck?: PowerCheck;
}

/** One source of generation: the name its publisher gives it and its figure, in megawatts. */
export interface GenerationSource {
  readonly name: string;
  readonly power: Fact;
}

/**
 * Where the electricity of a zone came from at one time: the latest for which the publisher
 * gives figures for nearly all of the generation. A figure below zero is a plant taking power.
 */
export interface GenerationMix {
  /** Every source with a figure at that time, the largest first. */
  readonly sources: readonly GenerationSource[];
  /** The sum of the figures above zero, megawatts. */
  readonly total: Fact;
  /** The demand of the zone at that same time; null where its publisher gives none. */
  readonly load?: Fact | null;
  /** Trade with the neighbours at that time, megawatts: above zero the zone imports, below it
   * exports; null where its publisher gives none. Generation plus this is close to the demand. */
  readonly exchange?: Fact | null;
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
  /** Null where the source lists no generation; absent in a reading older than this field. */
  readonly generation?: GenerationMix | null;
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

/**
 * How the internet probes of a zone behaved over the window. A probe drops when its power or its
 * internet line is cut, or when it stops reaching its network: counts, never a single probe.
 */
export interface ZoneDrops {
  /** Times a probe went silent after reporting, during the window. */
  readonly drops: Fact;
  /** Those of them after which the probe reported again within thirty minutes. */
  readonly short: Fact;
  /** The part of the probe-time of the window with the probe reporting, from 0 to 1. */
  readonly connected: Fact;
  /** Drops that began in each hour of the window, the oldest first. */
  readonly perHour: readonly number[];
  /** The bin at which most probes dropped at once, and how many; null with no drop. */
  readonly peak: { readonly bin: Bin; readonly count: number } | null;
  /** Areas of about 100 km with a drop, where five probes or more are registered: the centre of
   * the area, never the place of a probe. */
  readonly areas: readonly { readonly lat: number; readonly lon: number; readonly drops: number }[];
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
  /** Per zone with internet probes; absent in a reading older than this field. */
  readonly drops?: Readonly<Record<Zone, ZoneDrops>>;
  /** Distributor notices where covered, optional for older snapshots. */
  readonly distributorOutages?: Readonly<Record<Zone, DistributorReport>>;
}

export const STATE_STALE_SECONDS = 45 * 60;
