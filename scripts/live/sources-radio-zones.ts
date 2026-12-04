import { countryLookup, locatorCountry } from "./country-lookup.ts";
import type { LiveWindow } from "./fetch-window.ts";
import { getJson, type FetchDeps, type SourceResult, type Tally } from "./http.ts";
import {
  COUNT_MAX_AGE_SECONDS,
  RADIO_RECENT_SECONDS,
  RADIO_RULE,
  fetchRadio,
  radioRow,
} from "./sources-devices.ts";

export const RADIO_COUNTRY_RULE =
  "Reporting: receivers heard in the last 20 minutes. Expected: receivers heard in the last eight hours. " +
  "Country counts use approximate radio grid squares and omit unclear locations. " +
  "Radio conditions affect reception. These counts are outside the detector.";

export function radioLocatorQuery(w: LiveWindow): string {
  const at = (t: number): string => `toDateTime(${String(t)})`;
  return (
    "SELECT locator, count() AS expected, " +
    `countIf(seen >= ${at(w.end - RADIO_RECENT_SECONDS)}) AS reported, ` +
    "toUnixTimestamp(max(seen)) AS newest FROM " +
    "(SELECT substring(upper(argMax(rx_loc, time)), 1, 4) AS locator, max(time) AS seen FROM wspr.rx " +
    `WHERE time >= ${at(w.start)} AND time < ${at(w.end)} GROUP BY rx_sign) ` +
    "GROUP BY locator FORMAT JSONCompact"
  );
}

type Located = {
  readonly locator: string;
  readonly expected: number;
  readonly reported: number;
  readonly newest: number;
};
const size = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n : NaN;
};

function readGroups(body: unknown): Located[] | null {
  const b = body as { readonly meta?: unknown; readonly data?: unknown } | null;
  if (!Array.isArray(b?.meta) || !Array.isArray(b.data)) return null;
  const names = (b.meta as unknown[]).map((m) => (m as { name?: unknown } | null)?.name);
  const fields = ["locator", "expected", "reported", "newest"].map((n) => names.indexOf(n));
  if (fields.includes(-1)) return null;
  const groups: Located[] = [];
  for (const row of b.data as unknown[]) {
    if (!Array.isArray(row)) return null;
    const [loc, e, r, t] = fields.map((i) => (row as unknown[])[i]);
    const [expected, reported, newest] = [size(e), size(r), size(t)];
    if (
      typeof loc !== "string" ||
      [expected, reported, newest].some(Number.isNaN) ||
      reported > expected
    )
      return null;
    groups.push({ locator: loc, expected, reported, newest });
  }
  return groups;
}

export function countryCounts(groups: readonly Located[], zones: readonly string[]) {
  const find = countryLookup(zones);
  const byZone: Record<string, Tally> = {};
  const total = { reported: 0, expected: 0 };
  let observedAt = 0;
  for (const group of groups) {
    total.reported += group.reported;
    total.expected += group.expected;
    observedAt = Math.max(observedAt, group.newest);
    const zone = locatorCountry(group.locator, find);
    if (zone === null) continue;
    const old = byZone[zone];
    byZone[zone] = {
      reported: (old?.reported ?? 0) + group.reported,
      expected: (old?.expected ?? 0) + group.expected,
      newest: Math.max(old?.newest ?? 0, group.newest),
    };
  }
  return { byZone, total, observedAt };
}

export async function fetchRadioWithZones(
  deps: FetchDeps,
  window: LiveWindow,
  zones: readonly string[],
): Promise<SourceResult> {
  const base = { id: "wspr", files: {} };
  const query = encodeURIComponent(radioLocatorQuery(window));
  const result = await getJson(deps, `https://db1.wspr.live/?query=${query}`);
  if (!result.ok) {
    return result.status === undefined
      ? { ...base, answered: false, note: `count: ${result.reason}` }
      : fetchRadio(deps, window);
  }
  const groups = readGroups(result.body);
  const fallback = groups === null ? radioRow(result.body) : null;
  if (groups === null && fallback === null) return fetchRadio(deps, window);
  const data =
    groups !== null
      ? countryCounts(groups, zones)
      : {
          byZone: {},
          total: { expected: fallback?.expected ?? 0, reported: fallback?.reported ?? 0 },
          observedAt: fallback?.newest ?? 0,
        };
  if (data.observedAt < window.end - COUNT_MAX_AGE_SECONDS)
    return { ...base, answered: false, note: "its newest observation is too old to count" };
  const rule =
    groups === null || Object.keys(data.byZone).length === 0 ? RADIO_RULE : RADIO_COUNTRY_RULE;
  return { ...base, answered: true, note: null, counts: { family: "radio", ...data, rule } };
}
