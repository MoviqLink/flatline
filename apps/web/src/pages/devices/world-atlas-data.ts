import type { Translate } from "../../i18n/translate.js";
import { utcStamp } from "../../ui/time.js";
import type { FetchLike } from "../../data/loaders.js";
import { anchorsFor, type CountryCollection } from "../../map/countries.js";
import { epoch, record, text } from "./territory-observation-input.js";

export interface AtlasCountry {
  readonly countryCode: string;
  readonly individuals: number | null;
}
export interface AtlasIndex {
  readonly cutoffAt: number;
  readonly countries: readonly AtlasCountry[];
}

const INDEX_PATH = "/territory/v1/index.json";
const CODE = /^[A-Z]{2}$/;
const count = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function readAtlasIndex(raw: unknown): AtlasIndex | null {
  if (
    !record(raw) ||
    raw["schemaVersion"] !== 1 ||
    !epoch(raw["cutoffAt"]) ||
    !Array.isArray(raw["countries"])
  )
    return null;
  const byCountry = new Map<string, AtlasCountry>();
  for (const rawCountry of raw["countries"] as unknown[]) {
    if (!record(rawCountry)) continue;
    const { countryCode, probeCount, stationCount, sensorCount } = rawCountry;
    if (!text(countryCode) || !CODE.test(countryCode)) continue;
    const individuals =
      count(probeCount) && count(stationCount) && count(sensorCount)
        ? probeCount + stationCount + sensorCount
        : null;
    byCountry.set(countryCode, { countryCode, individuals });
  }
  return { cutoffAt: raw["cutoffAt"], countries: [...byCountry.values()] };
}

export async function fetchAtlasIndex(fetchImpl: FetchLike): Promise<AtlasIndex | null> {
  const response = await fetchImpl(INDEX_PATH);
  return response.ok ? readAtlasIndex(await response.json()) : null;
}

export function countryPoints(shapes: CountryCollection, countries: readonly AtlasCountry[]) {
  const counts = new Map(countries.map((entry) => [entry.countryCode, entry.individuals]));
  return anchorsFor(shapes, [...counts.keys()]).flatMap(({ zone, lng, lat }) => {
    const value = counts.get(zone);
    return value !== undefined && value !== null && value > 0
      ? [{ longitude: lng, latitude: lat, code: zone, count: value }]
      : [];
  });
}

export function inventorySummary(index: AtlasIndex, t: Translate): string | null {
  const known = index.countries.filter((country) => country.individuals !== null);
  if (known.length === 0) return null;
  const count = known.reduce((sum, country) => sum + (country.individuals ?? 0), 0);
  return (
    t("{count} mapped devices across {countries} countries", { count, countries: known.length }) +
    " · " +
    t("Archive cut-off: {time}", { time: utcStamp(index.cutoffAt) })
  );
}
