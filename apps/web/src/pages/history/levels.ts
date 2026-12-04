import type { ScoreboardFile } from "@flatline/catalog-types";
import { highestLevel, isEventRow } from "../../scoreboard/EventRows.js";

/** Only events that reached the confirmed level have a place in the replay catalogue. */
export function confirmedEvents(file: ScoreboardFile): ReadonlyMap<string, number | null> {
  const events = new Map<string, number | null>();
  for (const row of file.detection.rows) {
    if (!isEventRow(row) || highestLevel(row) !== "confirmed") continue;
    const peaks = row.zones
      .map((zone) => zone["peakFusedDarkShare"])
      .filter((value): value is number => typeof value === "number" && value >= 0 && value <= 1);
    events.set(row.event, peaks.length ? Math.max(...peaks) : null);
  }
  return events;
}
