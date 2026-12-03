// What the scoreboard says about each replayed event: the highest level reached and the peak dark share.
import type { ScoreboardFile } from "@flatline/catalog-types";
import { isEventRow, highestLevel } from "../../scoreboard/EventRows.js";

export type EventLevel = "confirmed" | "watch" | "none";
export interface EventSummary {
  readonly level: EventLevel;
  readonly peakDarkShare: number | null;
}

/** By event id. An event the scoreboard does not list has no entry: it is "not scored", never "missed". */
export function eventSummaries(file: ScoreboardFile | null): ReadonlyMap<string, EventSummary> {
  const out = new Map<string, EventSummary>();
  if (file === null) return out;
  for (const row of file.detection.rows) {
    if (!isEventRow(row)) continue;
    const level = highestLevel(row);
    const peaks = row.zones
      .map((z) => z["peakFusedDarkShare"])
      .filter((v): v is number => typeof v === "number");
    out.set(row.event, {
      level: level === "confirmed" || level === "watch" ? level : "none",
      peakDarkShare: peaks.length === 0 ? null : Math.max(...peaks),
    });
  }
  return out;
}

export type HistoryFilter = "all" | "confirmed" | "watch" | "missed" | "simulation";

export const FILTERS: readonly { readonly key: HistoryFilter; readonly label: string }[] = [
  { key: "all", label: "All" },
  { key: "confirmed", label: "Confirmed" },
  { key: "watch", label: "Watch only" },
  { key: "missed", label: "Not detected" },
  { key: "simulation", label: "Simulation" },
];

export function matchesFilter(
  filter: HistoryFilter,
  kind: string,
  summary: EventSummary | undefined,
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "simulation":
      return kind === "simulation";
    case "confirmed":
      return summary?.level === "confirmed";
    case "watch":
      return summary?.level === "watch";
    case "missed":
      return summary?.level === "none";
  }
}
