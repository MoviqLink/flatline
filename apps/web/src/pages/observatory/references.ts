import type { FetchLike, LoadResult } from "../../data/loaders.js";
import { NIGHT_LAYER, isNightDate } from "../overview/satellite.js";

export interface NightReference {
  readonly dates: readonly string[];
  readonly sha256: string;
}

export const referenceImageUrl = (zone: string): string => "/observatory/" + zone + ".png";

function isReference(value: unknown): value is NightReference {
  if (typeof value !== "object" || value === null) return false;
  const { dates, sha256 } = value as Partial<NightReference>;
  return (
    Array.isArray(dates) &&
    dates.length === 3 &&
    dates.every(isNightDate) &&
    new Set(dates).size === dates.length &&
    typeof sha256 === "string" &&
    /^[a-f0-9]{64}$/.test(sha256)
  );
}

export async function loadNightReferences(
  fetchImpl: FetchLike,
): Promise<LoadResult<Readonly<Record<string, NightReference>>>> {
  const response = await fetchImpl("/observatory/index.json");
  if (!response.ok)
    return { ok: false, status: "unreachable", reason: "Reference images could not be loaded." };

  const index = (await response.json()) as {
    schemaVersion?: unknown;
    layer?: unknown;
    method?: unknown;
    zones?: unknown;
  } | null;
  if (
    index?.schemaVersion !== 1 ||
    index.layer !== NIGHT_LAYER ||
    index.method !== "pixel-rgb-median" ||
    typeof index.zones !== "object" ||
    index.zones === null
  )
    return { ok: false, status: "invalid", reason: "Reference image index is invalid." };

  return {
    ok: true,
    value: Object.fromEntries(
      Object.entries(index.zones).filter(
        (entry): entry is [string, NightReference] =>
          /^[A-Z]{2}$/.test(entry[0]) && isReference(entry[1]),
      ),
    ),
  };
}
