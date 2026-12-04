export interface ArchiveWindow {
  readonly startAt: number;
  readonly endAt: number;
}
import type { WeatherReport } from "./territory-weather.js";

export type Presence = "reporting" | "quiet" | "unknown";
export interface TerritoryObservation {
  readonly observedAt: number;
  readonly capturedAt?: number;
  readonly status?: Exclude<Presence, "unknown">;
  readonly timePrecision?: "day";
  readonly weather?: WeatherReport;
  readonly position?: { readonly latitude: number; readonly longitude: number };
  readonly archiveWindow?: ArchiveWindow;
  readonly archiveWindows?: readonly ArchiveWindow[];
  readonly metrics: Readonly<Record<string, number>>;
}
export const locationPrecisions = [
  "published-station",
  "published-probe",
  "published-sensor",
  "approximate-cell",
] as const;
export interface TerritoryNode {
  readonly id: string;
  readonly label?: string;
  readonly family: string;
  readonly sourceId: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly locationPrecision: (typeof locationPrecisions)[number];
  readonly precisionKm: number | null;
  readonly lastObservedAt: number;
  readonly cadenceSeconds: number | null;
  readonly status: Presence;
  readonly statusObservedAt?: number;
  readonly observations: readonly TerritoryObservation[];
}
export interface TerritoryCountry {
  readonly cutoffAt: number;
  readonly nodes: readonly TerritoryNode[];
  readonly sources: readonly {
    readonly id: string;
    readonly label: string;
    readonly license: string;
  }[];
}
