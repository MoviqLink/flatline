import type { FetchLike } from "../../data/loaders.js";

const ROOT = "/live/satellite";
export const NIGHT_LAYER = "VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance";

export interface NightImage {
  readonly date: string;
  readonly acquiredAt: string | null;
  readonly width: number;
  readonly height: number;
}

export const nightImageUrl = (zone: string, date: string): string => `${ROOT}/${zone}-${date}.png`;

export const isNightDate = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;

const dimension = (value: unknown): boolean =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 1280;

function validImage(raw: unknown): raw is NightImage {
  if (typeof raw !== "object" || raw === null) return false;
  const { date, width, height, acquiredAt } = raw as Partial<NightImage>;
  return (
    isNightDate(date) &&
    dimension(width) &&
    dimension(height) &&
    (acquiredAt === null ||
      (typeof acquiredAt === "string" &&
        acquiredAt.startsWith(date) &&
        acquiredAt.endsWith("Z") &&
        Number.isFinite(Date.parse(acquiredAt))))
  );
}

export async function loadNightImages(
  fetchImpl: FetchLike,
): Promise<Readonly<Record<string, NightImage>>> {
  try {
    const response = await fetchImpl(`${ROOT}/index.json`);
    if (!response.ok) return {};
    const raw = (await response.json()) as {
      readonly layer?: unknown;
      readonly zones?: unknown;
    } | null;
    if (raw?.layer !== NIGHT_LAYER || typeof raw.zones !== "object" || raw.zones === null)
      return {};
    return Object.fromEntries(
      Object.entries(raw.zones).filter(
        (entry): entry is [string, NightImage] =>
          /^[A-Z]{2}$/.test(entry[0]) && validImage(entry[1]),
      ),
    );
  } catch {
    return {};
  }
}
