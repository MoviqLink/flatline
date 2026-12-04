import { countryLookup } from "./country-lookup.ts";
import type { LiveWindow } from "./fetch-window.ts";
import {
  getJson,
  type FetchDeps,
  type PublicDeviceSite,
  type SourceResult,
  type Tally,
} from "./http.ts";

import { AIRPORTS, DEVICE_SOURCES, type CoverageSource } from "./device-coverage-info.ts";

type Row = Readonly<Record<string, unknown>>;
const obj = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(obj) : []);
const coordinate = (n: unknown, span: number): n is number =>
  typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= span;

function offline(id: CoverageSource, note: string): SourceResult {
  return { id, answered: false, note, files: {} };
}

function counted(
  id: CoverageSource,
  byZone: Record<string, Tally>,
  observedAt: number,
  publicSites?: readonly PublicDeviceSite[],
): SourceResult {
  const values = Object.values(byZone);
  const total = {
    expected: values.reduce((n, t) => n + t.expected, 0),
    reported: values.reduce((n, t) => n + t.reported, 0),
  };
  return {
    id,
    answered: true,
    files: {},
    note: null,
    counts: {
      family: id,
      byZone,
      total,
      observedAt,
      rule: DEVICE_SOURCES[id].rule,
      ...(publicSites === undefined ? {} : { publicSites }),
    },
  };
}

export async function fetchMetar(
  deps: FetchDeps,
  zones: readonly string[],
  w: LiveWindow,
): Promise<SourceResult> {
  const id = "awc-metar";
  const airports = zones.flatMap((z) =>
    AIRPORTS[z] === undefined ? [] : [[AIRPORTS[z] as string, z] as const],
  );
  const codes = new Map(airports);
  if (codes.size === 0) return offline(id, "No reference stations in these countries");
  const url =
    "https://aviationweather.gov/api/data/metar?ids=" +
    [...codes.keys()].join(",") +
    "&format=json&hours=2";
  const got = await getJson(deps, url);
  if (!got.ok) return offline(id, got.reason);
  const observed: Record<string, number> = {};
  const sites = new Map<string, PublicDeviceSite>();
  for (const row of rows(got.body)) {
    const [icao, at] = [row["icaoId"], row["obsTime"]];
    const zone = typeof icao === "string" ? codes.get(icao) : undefined;
    if (
      typeof icao !== "string" ||
      zone === undefined ||
      typeof at !== "number" ||
      !Number.isInteger(at) ||
      at > w.end ||
      at <= (observed[zone] ?? 0)
    )
      continue;
    observed[zone] = at;
    const [latitude, longitude] = [row["lat"], row["lon"]];
    if (coordinate(latitude, 90) && coordinate(longitude, 180)) {
      sites.set(zone, { station: icao, zone, latitude, longitude, lastReportAt: at });
    }
  }
  const last = Math.max(0, ...Object.values(observed));
  if (last < w.end - 90 * 60) return offline(id, "No recent airport report");
  const byZone: Record<string, Tally> = {};
  for (const zone of codes.values()) {
    const t = observed[zone];
    byZone[zone] = {
      expected: 1,
      reported: t !== undefined && t >= w.end - 90 * 60 ? 1 : 0,
      newest: t ?? w.end,
    };
  }
  return counted(id, byZone, last, [...sites.values()]);
}

export async function fetchOpenSenseMap(
  deps: FetchDeps,
  zones: readonly string[],
  w: LiveWindow,
): Promise<SourceResult> {
  const id = "opensensemap";
  const got = await getJson(deps, "https://api.opensensemap.org/boxes?minimal=true");
  if (!got.ok) return offline(id, got.reason);
  const find = countryLookup(zones);
  const boxes = new Map<string, { zone: string; at: number }>();
  for (const row of rows(got.body)) {
    const [key, exposure, at] = [row["_id"], row["exposure"], row["lastMeasurementAt"]];
    const loc = row["currentLocation"];
    const xy = obj(loc) ? loc["coordinates"] : null;
    if (
      typeof key !== "string" ||
      (exposure !== "indoor" && exposure !== "outdoor") ||
      !Array.isArray(xy)
    )
      continue;
    const [x, y] = xy as unknown[];
    if (!coordinate(x, 180) || !coordinate(y, 90)) continue;
    const zone = find([x, y]);
    if (zone === null) continue;
    const last = typeof at === "string" ? Math.floor(Date.parse(at) / 1000) : NaN;
    const t = Number.isFinite(last) && last <= w.end ? last : 0;
    if (!boxes.has(key) || t > (boxes.get(key)?.at ?? 0)) boxes.set(key, { zone, at: t });
  }
  const byZone: Record<string, Tally> = {};
  let newest = 0;
  for (const { zone, at } of boxes.values()) {
    const old = byZone[zone];
    newest = Math.max(newest, at);
    byZone[zone] = {
      expected: (old?.expected ?? 0) + 1,
      reported: (old?.reported ?? 0) + Number(at >= w.end - 3600),
      newest: Math.max(old?.newest ?? 0, at),
    };
  }
  if (newest < w.end - 3600) return offline(id, "No recent sensor measurement");
  return counted(id, byZone, newest);
}
