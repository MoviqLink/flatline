// The `devices` part: per family of devices, how many reported in the last bin and how many are
// expected, over the watch list and per zone, and the reporting share of the last eight hours.
// Counts come from the device observations (n devices expected, the silent ones named). A family
// the engine counts by heartbeat has only a worldwide figure; its per-zone counts are not read.
// A family counted outside the engine (sources-devices.ts) brings its own counts and its rule.
import type { DeviceCount, DeviceFamily, Fact, ReplayBundle } from "@flatline/catalog-types";
import type { BuildInput } from "../build-catalog/types.ts";
import type { SourceResult, Tally } from "./http.ts";
import { DEVICE_SOURCES } from "./device-coverage-info.ts";

const LABELS: Readonly<Record<string, string>> = {
  "ripe-atlas-probes": "Internet probes",
  "citizen-sensors": "Air sensors",
  radio: "Radio receivers",
  "awc-metar": DEVICE_SOURCES["awc-metar"].label,
  opensensemap: DEVICE_SOURCES.opensensemap.label,
};
const HEARTBEAT_NOTE = "Counts per zone are not read for this family in a live reading.";

const count = (v: number, ids: readonly string[], at: number, now: number): Fact => ({
  value: v,
  unit: "count",
  sourceId: ids,
  observedAt: at,
  retrievedAt: now,
  certainty: "measured",
});

export function devicesOf(
  input: BuildInput,
  bundle: ReplayBundle,
  lastBin: number,
  now: number,
  results: readonly SourceResult[] = [],
): Record<string, DeviceFamily> {
  const out: Record<string, DeviceFamily> = {};
  const byZone = new Map<string, Record<string, DeviceCount>>();
  const share = new Map<string, Record<string, (number | null)[]>>();
  for (const z of input.zones) {
    z.observations.forEach((list, i) => {
      for (const o of list) {
        if (o.kind !== "device") continue;
        const d = z.descriptors.find((x) => x.family === o.family);
        const ids = d?.sourceIds ?? [];
        const zs = share.get(o.family) ?? {};
        const row = zs[z.zone] ?? new Array<number | null>(z.observations.length).fill(null);
        row[i] = o.n === 0 ? null : (o.n - o.silentDeviceIds.length) / o.n;
        zs[z.zone] = row;
        share.set(o.family, zs);
        if (i !== z.observations.length - 1) continue;
        const zc = byZone.get(o.family) ?? {};
        zc[z.zone] = {
          reported: count(o.n - o.silentDeviceIds.length, ids, lastBin, now),
          expected: count(o.n, ids, lastBin, now),
        };
        byZone.set(o.family, zc);
      }
    });
  }
  for (const [family, zones] of [...byZone].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const all = Object.values(zones);
    const ids = [...new Set(all.flatMap((c) => c.expected.sourceId))].sort();
    const sum = (f: (c: DeviceCount) => number): number => all.reduce((s, c) => s + f(c), 0);
    out[family] = {
      label: LABELS[family] ?? family,
      worldwide: {
        reported: count(
          sum((c) => c.reported.value),
          ids,
          lastBin,
          now,
        ),
        expected: count(
          sum((c) => c.expected.value),
          ids,
          lastBin,
          now,
        ),
      },
      byZone: zones,
      shareByZone: share.get(family) ?? {},
      note: null,
    };
  }
  const counts = bundle.familyCounts[String(lastBin)] ?? {};
  for (const [family, c] of Object.entries(counts)) {
    if (out[family] !== undefined || c.expected === null || c.silent === null) continue;
    out[family] = {
      label: LABELS[family] ?? family,
      worldwide: {
        reported: { ...c.expected, value: c.expected.value - c.silent.value },
        expected: c.expected,
      },
      byZone: {},
      shareByZone: {},
      note: HEARTBEAT_NOTE,
    };
  }
  for (const r of results) {
    const c = r.answered ? r.counts : undefined;
    if (c === undefined || out[c.family] !== undefined) continue;
    const facts = (t: Tally): DeviceCount => ({
      reported: count(t.reported, [r.id], t.newest || c.observedAt, now),
      expected: count(t.expected, [r.id], t.newest || c.observedAt, now),
    });
    const family = {
      label: LABELS[c.family] ?? c.family,
      worldwide: facts(c.total),
      byZone: Object.fromEntries(Object.entries(c.byZone).map(([z, t]) => [z, facts(t)])),
      shareByZone: {},
      note: c.rule,
      ...(c.publicSites === undefined ? {} : { publicSites: c.publicSites }),
    };
    out[c.family] = family;
  }
  return out;
}
