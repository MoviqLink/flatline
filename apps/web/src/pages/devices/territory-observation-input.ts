import type { Presence, TerritoryObservation } from "./territory-types.js";
import { readWeather } from "./territory-weather.js";

export const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
export const text = (v: unknown): v is string => typeof v === "string" && v.length > 0;
export const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
export const epoch = (v: unknown): v is number =>
  finite(v) && Number.isSafeInteger(v) && v >= 0 && v <= 253402300799;
export const publishedStatus = (v: unknown): v is Exclude<Presence, "unknown"> =>
  v === "reporting" || v === "quiet";

function archivedWindow(raw: unknown, observedAt: number, cutoffAt: number) {
  if (!record(raw)) return;
  const { startAt, endAt } = raw;
  if (
    epoch(startAt) &&
    epoch(endAt) &&
    startAt < endAt &&
    startAt <= observedAt &&
    observedAt <= endAt &&
    endAt <= cutoffAt
  )
    return { startAt, endAt };
}
export function readObservation(v: unknown, cutoffAt: number): TerritoryObservation[] {
  if (!record(v) || !epoch(v["observedAt"]) || v["observedAt"] > cutoffAt) return [];
  const metrics = record(v["metrics"])
    ? Object.fromEntries(
        Object.entries(v["metrics"]).filter((entry): entry is [string, number] => finite(entry[1])),
      )
    : {};
  const status = v["status"];
  const position = v["position"];
  const observedAt = v["observedAt"];
  const window = archivedWindow(v["archiveWindow"], observedAt, cutoffAt);
  const windows = Array.isArray(v["archiveWindows"])
    ? v["archiveWindows"].flatMap((raw: unknown) => archivedWindow(raw, observedAt, cutoffAt) ?? [])
    : [];
  const weather = readWeather(v["weather"]);
  return [
    {
      observedAt: v["observedAt"],
      ...(publishedStatus(status) ? { status } : {}),
      ...(epoch(v["capturedAt"]) && v["capturedAt"] <= cutoffAt
        ? { capturedAt: v["capturedAt"] }
        : {}),
      ...(v["timePrecision"] === "day" ? { timePrecision: "day" } : {}),
      ...(record(position) &&
      finite(position["latitude"]) &&
      finite(position["longitude"]) &&
      Math.abs(position["latitude"]) <= 90 &&
      Math.abs(position["longitude"]) <= 180
        ? { position: { latitude: position["latitude"], longitude: position["longitude"] } }
        : {}),
      ...(window ? { archiveWindow: window } : {}),
      ...(windows.length > 0 ? { archiveWindows: windows } : {}),
      ...(weather === undefined ? {} : { weather }),
      metrics,
    },
  ];
}
