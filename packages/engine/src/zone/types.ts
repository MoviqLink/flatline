/**
 * Plain data shared by the modules of one zone update (`zone-update.ts`). Everything here is
 * numbers, strings, booleans, nulls, arrays and plain objects, so it round-trips through JSON
 * (Requirements 1.7 and 24.2).
 */
import type { SlotBin } from "../baseline/ring.js";
import type { BaselineOutcome } from "../baseline/baseline.js";
import type { WindowPoint } from "../baseline/same-day.js";
import type { AttributionState } from "../attribution/sprt.js";
import type { LevelFilterState } from "../evidence/level-evidence.js";
import type { DeviceRhythm } from "../evidence/heartbeat-silence.js";
import type { LateWindow } from "../late-data/late-window.js";
import type { EpisodeState } from "../levels/episode.js";
import type { SlotRing } from "../types/slot.js";
import type { Bin, WitnessDescriptor } from "../types/witness.js";
import type { BaselineKind, ZoneResult } from "../types/zone-result.js";
import type { BlockId, FamilyId, Zone } from "../types/zone.js";

/** How a Family is measured. A heartbeat Family has no down event: silence is the signal. */
export type FamilyType = "device" | "heartbeat" | "level" | "routes";

export interface ZoneSignal {
  readonly signal: string;
  /** The registry evidence flag: only a signal with it set is weighed. */
  readonly evidence: boolean;
  /** Frequency: the evidence is the two-sided one. */
  readonly twoSided?: boolean;
}

/** The registry declaration of a Family as plain data (the engine imports no adapter). */
export interface ZoneWitness extends WitnessDescriptor {
  readonly type: FamilyType;
  /** Seconds; absent means the default slot of the settings. */
  readonly baselineSlot?: number;
  /** Level Families: their signals. */
  readonly signals?: readonly ZoneSignal[];
  /** Frequency: the Zones the series serves. */
  readonly servedZones?: readonly Zone[];
}

/** What is stored in the late window for one observation of one bin. */
export type StepValue =
  | { readonly kind: "device"; readonly n: number; readonly silentDeviceIds: readonly string[] }
  | { readonly kind: "level"; readonly value: number | null }
  | { readonly kind: "routes"; readonly ratio: number | null }
  | {
      readonly kind: "reports";
      /** Heartbeat reports of one Family and bin, by device id: times are sorted and distinct. */
      readonly devices: Readonly<
        Record<string, { readonly source: string; readonly ts: readonly number[] }>
      >;
    }
  | { readonly kind: "status"; readonly unreachable: boolean };

/** The memory of one baseline: slot rings, the same-day window and the slot being filled. */
export interface MemoryState {
  readonly slots: Readonly<Record<string, SlotRing>>;
  readonly sameDayWindow: readonly WindowPoint[];
  readonly pending: { readonly slotStart: number; readonly bins: readonly SlotBin[] } | null;
}

export interface SignalState {
  readonly memory: MemoryState;
  readonly filter: LevelFilterState;
}

export interface FamilyState {
  readonly memory: MemoryState;
  readonly signals: Readonly<Record<string, SignalState>>;
  readonly fleetDrift: number | null;
  readonly darkShareWindow: readonly number[];
  readonly cusum: number;
  readonly cusumLastZeroBin: Bin | null;
  readonly gapRings: Readonly<Record<string, DeviceRhythm & { readonly source: string }>>;
  /** Time of the newest observation that counts for staleness; null when there is none. */
  readonly newestAt: number | null;
  /** Routing: the latest ratio seen, kept between bins. */
  readonly lastRatio: number | null;
}

/** Everything `assembleZoneResult` needs from the step, as plain numbers. */
export interface BinView {
  readonly pOutage: number;
  readonly zoneStatistic: number;
  readonly blockStatistics: Readonly<Record<BlockId, number>>;
  readonly episode: ZoneResult["episode"];
  readonly attribution: ZoneResult["attribution"];
  readonly fusedDarkShare: number;
  readonly fusedInterval: {
    readonly lower: number;
    readonly upper: number;
    readonly intervalWidened: boolean;
    readonly fullRangeNoBetaFit: boolean;
  };
  readonly fusedSourceIds: readonly string[];
  readonly families: Readonly<
    Record<
      FamilyId,
      {
        readonly mean: number;
        readonly interval: BinView["fusedInterval"];
        readonly sourceIds: readonly string[];
      }
    >
  >;
  readonly disagreements: ZoneResultDisagreements;
  readonly durationHours: number;
  readonly baselines: Readonly<Record<FamilyId, { kind: BaselineKind; weeks: number }>>;
  readonly witnesses: ZoneResult["witnesses"];
  readonly creditLines: readonly string[];
  readonly supportingFamilies: readonly FamilyId[];
}

export type ZoneResultDisagreements = readonly {
  readonly families: readonly [FamilyId, FamilyId];
  readonly a: number;
  readonly b: number;
}[];

/** The state of one zone: the `S` of the late window. */
export interface ZoneState {
  readonly families: Readonly<Record<FamilyId, FamilyState>>;
  /** Log-odds of the two-state model; null until the first bin (then the resting state). */
  readonly logOdds: number | null;
  readonly episode: EpisodeState;
  /** The baselines of the opening bin, kept while an Episode is open; keys are `family` or `family|signal`. */
  readonly frozenBaselines: Readonly<Record<string, BaselineOutcome>> | null;
  readonly attribution: AttributionState;
  /** The last bin scored, or null before the first. */
  readonly lastBin: Bin | null;
  readonly view: BinView | null;
}

/** What the caller stores between runs: plain data, JSON round-trippable. */
export interface ZoneEngineState {
  readonly zone: Zone;
  readonly core: ZoneState;
  readonly window: LateWindow<ZoneState, StepValue>;
}
