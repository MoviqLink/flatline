// Shapes shared by apps/web and the replay catalogue generator.
// Source of truth: .kiro/specs/observatory-map/design.md, "Data Models".
// Type-only imports: this package has no runtime import of the engine.
// `Bin` is exported by the engine (`packages/engine/src/index.ts`), so it is re-exported here and
// no local alias is needed.
import type { Bin, Certainty, FamilyId, Fact, Unit, Zone, ZoneResult } from "@flatline/engine";

export type { Bin, Certainty, FamilyId, Fact, Unit, Zone, ZoneResult };

export type BundleKind = "recorded" | "simulation" | "live";

export interface VerifiedAccount {
  readonly verdict: "match" | "differs" | "no-precise-source";
  /** null only when the verdict is no-precise-source. */
  readonly sourceGrade: "official" | "press" | "encyclopedia" | null;
  readonly sourceUrl: string | null;
  readonly quote: string | null;
  readonly localTime: string | null;
  /** ISO 8601; null when the verdict is no-precise-source. */
  readonly verifiedOnsetUtc: string | null;
  /** ISO 8601; always present. */
  readonly assumedOnsetUtc: string;
}

export interface BeaconCell {
  /** Stable key: grid cell x "/" y at the cell's own resolution. */
  readonly cellId: string;
  readonly family: FamilyId;
  /** Centre of the cell, never a device position. */
  readonly lat: number;
  /** Centre of the cell, never a device position. */
  readonly lon: number;
  /** At least 100; the validator rejects a smaller cell. */
  readonly cellSizeKm: number;
  /** Devices in this cell and bin. */
  readonly count: number;
  /** null when the cell spans no single registered Zone. */
  readonly zone: Zone | null;
}

export interface WitnessSeriesPoint {
  readonly t: Bin;
  /** null means the source did not publish the value. It is never zero. */
  readonly value: number | null;
}

export interface WitnessSeries {
  readonly family: FamilyId;
  readonly unit: Unit;
  /** The fused or derived series. Always present. */
  readonly points: readonly WitnessSeriesPoint[];
  /** null when the bundle does not carry the raw series. */
  readonly rawPoints: readonly WitnessSeriesPoint[] | null;
  readonly sourceId: readonly string[];
  /** Stated once for the whole series. */
  readonly observedAt: Bin | string;
  /** Stated once for the whole series. */
  readonly retrievedAt: Bin | string;
  /** Stated once for the whole series. */
  readonly certainty: Certainty;
  readonly creditLine: string;
  /** Link shown next to "Raw series not stored here". */
  readonly ownerUrl: string;
}

export interface FamilyCounterBin {
  /** Devices expected. null, never zero, when the bundle has no Fact for it. */
  readonly expected: Fact | null;
  /** Devices silent. null, never zero, when the bundle has no Fact for it. */
  readonly silent: Fact | null;
}

export interface ReplayBundle {
  readonly id: string;
  readonly kind: BundleKind;
  readonly name: string;
  /** ISO 8601. Present exactly when kind is "live": the `now` the reading was built with. */
  readonly generatedAt?: string;
  readonly zones: readonly Zone[];
  /** One IANA zone name per Zone. */
  readonly zoneTimeZones: Readonly<Record<Zone, string>>;
  /** The event's own IANA zone, for example "Europe/Madrid". */
  readonly timeZone: string;
  /** Ascending and evenly spaced. The interface assumes neither a count nor a length. */
  readonly bins: readonly Bin[];
  /** Keyed by Zone, then String(Bin). */
  readonly results: Readonly<Record<Zone, Readonly<Record<string, ZoneResult>>>>;
  /** Same keying as `results`; hindsight is true throughout. */
  readonly hindsight: Readonly<Record<Zone, Readonly<Record<string, ZoneResult>>>>;
  readonly series: Readonly<Record<Zone, readonly WitnessSeries[]>>;
  /** Keyed by String(Bin). */
  readonly beaconCells: Readonly<Record<string, readonly BeaconCell[]>>;
  /** Keyed by String(Bin), then Family. */
  readonly familyCounts: Readonly<Record<string, Readonly<Record<FamilyId, FamilyCounterBin>>>>;
  readonly creditLines: readonly string[];
  readonly verifiedAccount: VerifiedAccount;
  /** Registry ids of witnesses with no data in this build, ascending. Empty when none. */
  readonly missingWitnesses: readonly string[];
}

export interface CatalogEntry {
  readonly id: string;
  readonly name: string;
  readonly kind: BundleKind;
  readonly zones: readonly Zone[];
  readonly zoneTimeZones: Readonly<Record<Zone, string>>;
  /** Relative to catalog/, for example "iberia.json". */
  readonly bundlePath: string;
  readonly assumedOnsetUtc: string;
  readonly verifiedOnsetUtc: string | null;
  readonly timeZone: string;
  readonly verdict: "match" | "differs" | "no-precise-source";
  /** Same list as the bundle `missingWitnesses`. */
  readonly missingWitnesses: readonly string[];
  /** Hours from the assumed onset to the end of the recording. */
  readonly hoursAfterOnset: number;
}

export interface CatalogIndex {
  readonly generatedBy: {
    readonly script: string;
    readonly inputs: readonly string[];
    readonly generatedAt: string;
  };
  readonly events: readonly CatalogEntry[];
}

/**
 * A Fact as the scoreboard file writes it: the times may be ISO 8601 strings. Rate figures carry
 * the optional flags `isUpperBound` and `boundedNotVerified`.
 */
export interface ScoreboardFact {
  readonly value: number;
  readonly unit: Unit;
  readonly sourceId: readonly string[];
  readonly observedAt: Bin | string;
  readonly retrievedAt: Bin | string;
  readonly certainty: Certainty;
  readonly isUpperBound?: boolean;
  readonly boundedNotVerified?: boolean;
}

export type ScoreboardHeadlineValue =
  Fact | ScoreboardFact | "not run" | "not defined" | boolean | string | number;

export interface ScoreboardHeadline {
  readonly [field: string]: ScoreboardHeadlineValue;
}
