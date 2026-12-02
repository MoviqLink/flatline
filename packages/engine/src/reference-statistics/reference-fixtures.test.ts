/**
 * The reference statistics on the committed fixtures, against `reference/expected.json` and
 * `reference/earlier-weeks.json`. This test reads the disk (it is a test, not engine source) and
 * decompresses `.json.gz` with `node:zlib`. `reference/` and `fixtures/` are read, never written.
 * IODA and RIPEstat payloads are git-ignored; where they are absent their checks are skipped.
 */
/// <reference types="node" />
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

import { controlStatistic, settingsTable, type ZoneProbeFigures } from "./control.js";
import { earlierWeeksSummary, earlierWeekZones, type EarlierWeekZone } from "./earlier-weeks.js";
import { flattenEnergyCharts, flattenHeartbeat, flattenRedElectrica } from "./flatten.js";
import {
  ENERGY_CHARTS_SERIES,
  frequencyStatistic,
  gridStatistic,
  type GridPoint,
  type GridStatistic,
} from "./grid.js";
import {
  heartbeatStatistic,
  type HeartbeatReportRow,
  type HeartbeatStatistic,
} from "./heartbeat.js";
import { observatoryStatistic, type ObservatorySeries } from "./observatory.js";
import { probeStatistic, type DownEvent } from "./probe.js";
import { routingStatistic, type RoutingPoint } from "./routing.js";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const readJson = (path: string): unknown => JSON.parse(readFileSync(join(root, path), "utf8"));
const readGz = (path: string): unknown =>
  JSON.parse(gunzipSync(readFileSync(join(root, path))).toString("utf8"));
const epoch = (iso: string): number => Date.parse(iso) / 1000;

interface Connection {
  prb_id: number;
  timestamp: number;
  event: string;
  asn: number | null;
}
interface Probe {
  id: number;
  country_code: string | null;
  status_name: string;
}
interface ZoneInputs {
  probesConnected: number;
  downEvents: DownEvent[];
}

/** METHOD.md steps 1 to 3: group Connected probes and disconnect records by country. */
function zonesOf(dir: string, suffix: string): Map<string, ZoneInputs> {
  const probes = (readGz(`${dir}/probes${suffix}.json.gz`) as { objects: Probe[] }).objects;
  const connections = readGz(`${dir}/connections${suffix}.json.gz`) as Connection[];
  const countryOf = new Map<number, string>();
  const zones = new Map<string, ZoneInputs>();
  const zone = (cc: string): ZoneInputs => {
    let z = zones.get(cc);
    if (z === undefined) zones.set(cc, (z = { probesConnected: 0, downEvents: [] }));
    return z;
  };
  for (const p of probes) {
    if (p.country_code === null || p.country_code === "") continue;
    countryOf.set(p.id, p.country_code);
    if (p.status_name === "Connected") zone(p.country_code).probesConnected += 1;
  }
  for (const c of connections) {
    const cc = countryOf.get(c.prb_id);
    if (c.event !== "disconnect" || cc === undefined) continue;
    zone(cc).downEvents.push({
      deviceId: String(c.prb_id),
      t: c.timestamp,
      asn: c.asn === null ? null : String(c.asn),
    });
  }
  return zones;
}

interface ExpectedZone {
  country: string;
  probesConnected: number;
  peakDisconnected20min: number;
  peakShare: number | null;
  operatorsInPeak: number;
  baselineMedian20min: number;
  peakWindowStartUtc: string;
  observatoryMinOverNormal: Record<string, number | null>;
  observatoryNormalWeeks: Record<string, Record<string, number | null>>;
  routingMinOverNormal: { v4Prefixes: number | null; originNetworks: number | null };
}
interface ExpectedEvent {
  id: string;
  assumedOnsetUtc: string;
  zones: ExpectedZone[];
}
const expected = readJson("reference/expected.json") as {
  events: ExpectedEvent[];
  control: {
    windows: number;
    zoneHours: number;
    peakShareQuantiles: Record<string, number>;
    settings: {
      minShare: number;
      minProbes: number;
      minOperators: number;
      detected: string[];
      falseAlarms: number;
    }[];
  };
};
const events = expected.events;

const cache = new Map<string, Map<string, ZoneInputs>>();
function eventZones(id: string, suffix = ""): Map<string, ZoneInputs> {
  const key = `${id}${suffix}`;
  let z = cache.get(key);
  if (z === undefined) cache.set(key, (z = zonesOf(`fixtures/ripe-atlas/${id}`, suffix)));
  return z;
}
const isoUtc = (t: number): string => new Date(t * 1000).toISOString().replace(".000Z", "Z");

describe("probe statistic on the committed RIPE Atlas fixtures", () => {
  it.each(events.map((e) => [e.id, e] as const))("%s: every affected zone", (_id, event) => {
    const onset = epoch(event.assumedOnsetUtc);
    for (const z of event.zones) {
      const inputs = eventZones(event.id).get(z.country) ?? { probesConnected: 0, downEvents: [] };
      const got = probeStatistic(inputs.downEvents, inputs.probesConnected, onset);
      expect(inputs.probesConnected, `${event.id} ${z.country}`).toBe(z.probesConnected);
      expect(got.peakDisconnected20min, `${event.id} ${z.country}`).toBe(z.peakDisconnected20min);
      expect(got.operatorsInPeak, `${event.id} ${z.country}`).toBe(z.operatorsInPeak);
      expect(isoUtc(got.peakWindowStartUtc), `${event.id} ${z.country}`).toBe(z.peakWindowStartUtc);
      expect(got.baselineMedian20min, `${event.id} ${z.country}`).toBe(z.baselineMedian20min);
      expect(got.peakShare, `${event.id} ${z.country}`).toBe(z.peakShare);
      expect(got.windows).toHaveLength(93);
    }
  });
});

describe("control statistic and settings table on the committed fixtures", () => {
  /** Requirement 7.1: unaffected countries with at least 10 Connected probes, over the event window. */
  function controlsAndAffected(): { controls: ZoneProbeFigures[]; affected: ZoneProbeFigures[] } {
    const controls: ZoneProbeFigures[] = [];
    const affected: ZoneProbeFigures[] = [];
    for (const e of events) {
      const listed = new Set(e.zones.map((z) => z.country));
      for (const [cc, z] of eventZones(e.id)) {
        const isAffected = listed.has(cc);
        if (!isAffected && z.probesConnected < 10) continue;
        const p = probeStatistic(z.downEvents, z.probesConnected, epoch(e.assumedOnsetUtc));
        (isAffected ? affected : controls).push({ cc, probesConnected: z.probesConnected, ...p });
      }
    }
    return { controls, affected };
  }

  it("reproduces windows, zone-hours and quantiles", () => {
    const { controls } = controlsAndAffected();
    expect(controls).toHaveLength(expected.control.windows);
    expect(controls.length * 8).toBe(expected.control.zoneHours);
    const shares = controls.flatMap((z) => (z.peakShare === null ? [] : [z.peakShare]));
    expect(controlStatistic(shares)).toEqual(expected.control.peakShareQuantiles);
  });

  it("reproduces the false alarms of the eight rows, and the detected list of each event", () => {
    const { controls } = controlsAndAffected();
    const rows = settingsTable([], controls);
    expect(rows.map((r) => r.falseAlarms)).toEqual(
      expected.control.settings.map((r) => r.falseAlarms),
    );
    // The reference `detected` list is over the affected zones of all events together.
    const affected = controlsAndAffected().affected;
    const detected = settingsTable(affected, []).map((r) => r.detected);
    expect(detected).toEqual(expected.control.settings.map((r) => r.detected));
  });
});

interface RefEarlierZone {
  event: string;
  week: number;
  country: string;
  probesConnected: number;
  peakDisconnected20min: number;
  peakShare: number;
  operatorsInPeak: number;
  peakWindowStartUtc: string;
}
const earlier = readJson("reference/earlier-weeks.json") as {
  windows: number;
  zoneHours: number;
  peakShareQuantiles: Record<string, number>;
  settings: {
    minShare: number;
    minProbes: number;
    minOperators: number;
    falseAlarms: number;
    ofWhichInAffectedCountries: number;
  }[];
  weeks: { event: string; week: number; windowUtc: string[]; zones: number; zoneHours: number }[];
  affectedCountriesInEarlierWeeks: RefEarlierZone[];
  highestPeaks: RefEarlierZone[];
};

describe("earlier-week statistics on the committed RIPE Atlas fixtures", () => {
  const all: EarlierWeekZone[] = [];
  for (const e of events) {
    const listed = new Set(e.zones.map((z) => z.country));
    for (const week of [1, 2, 3] as const) {
      const inputs = [...eventZones(e.id, `.minus${week}w`)].map(([cc, z]) => ({
        cc,
        probesConnected: z.probesConnected,
        downEvents: z.downEvents,
        affectedInEvent: listed.has(cc),
      }));
      all.push(...earlierWeekZones(e.id, week, epoch(e.assumedOnsetUtc), inputs));
    }
  }
  const summary = earlierWeeksSummary(
    all,
    events.map((e) => e.id),
  );
  const asReference = (z: EarlierWeekZone): RefEarlierZone => ({
    event: z.event,
    week: z.week,
    country: z.cc,
    probesConnected: z.probesConnected,
    peakDisconnected20min: z.peakDisconnected20min,
    peakShare: z.peakShare as number,
    operatorsInPeak: z.operatorsInPeak,
    peakWindowStartUtc: isoUtc(z.peakWindowStartUtc),
  });

  it("counts the zones and zone-hours", () => {
    expect(summary.windows).toBe(earlier.windows);
    expect(summary.zoneHours).toBe(earlier.zoneHours);
    expect(summary.weeks.map((w) => [w.event, w.week, w.zones, w.zoneHours])).toEqual(
      earlier.weeks.map((w) => [w.event, w.week, w.zones, w.zoneHours]),
    );
    expect(summary.weeks.map((w) => [isoUtc(w.windowStartUtc), isoUtc(w.windowEndUtc)])).toEqual(
      earlier.weeks.map((w) => w.windowUtc),
    );
  });

  it("reproduces the quantiles and the eight settings rows", () => {
    expect(summary.peakShareQuantiles).toEqual(earlier.peakShareQuantiles);
    expect(summary.settings).toEqual(
      earlier.settings.map(({ minShare, minProbes, minOperators, falseAlarms, ofWhichInAffectedCountries }) => ({
        minShare, minProbes, minOperators, falseAlarms, ofWhichInAffectedCountries,
      })), // prettier-ignore
    );
  });

  it("reproduces the affected countries and the 25 highest peaks, in the reference order", () => {
    expect(summary.affectedCountriesInEarlierWeeks.map(asReference)).toEqual(
      earlier.affectedCountriesInEarlierWeeks.map(pickFields),
    );
    expect(summary.highestPeaks.map(asReference)).toEqual(earlier.highestPeaks.map(pickFields));
  });
});

/** The fields of a reference zone that the engine returns (the reference adds `affectedInEvent`). */
function pickFields(r: RefEarlierZone): RefEarlierZone {
  return {
    event: r.event,
    week: r.week,
    country: r.country,
    probesConnected: r.probesConnected,
    peakDisconnected20min: r.peakDisconnected20min,
    peakShare: r.peakShare,
    operatorsInPeak: r.operatorsInPeak,
    peakWindowStartUtc: r.peakWindowStartUtc,
  };
}

interface IodaSeries {
  datasource: string;
  from: number;
  step: number;
  values: unknown[];
}

/** METHOD.md: `data` holds series or lists of series; series whose values are not numbers are skipped. */
function iodaSeries(path: string): ObservatorySeries[] {
  const data = (readJson(path) as { data: unknown[] }).data.flat() as IodaSeries[];
  return data
    .filter((s) => Array.isArray(s.values) && s.values.some((v) => typeof v === "number"))
    .filter((s) => s.values.every((v) => v === null || typeof v === "number"))
    .map((s) => ({
      datasource: s.datasource,
      from: s.from,
      step: s.step,
      values: s.values as (number | null)[],
    }));
}

function ratios(path: string, onset: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of observatoryStatistic(iodaSeries(path), onset)) {
    if (r.ratio !== null) out[r.datasource] = r.ratio;
  }
  return out;
}

const present = (path: string): boolean => existsSync(join(root, path));
const ioda = events.every((e) =>
  e.zones.every((z) => present(`fixtures/ioda/${e.id}/${z.country}.json`)),
);
const ripestat = events.every((e) =>
  e.zones.every((z) => present(`fixtures/ripestat/${e.id}/${z.country}.json`)),
);

describe.skipIf(!ioda)("observatory statistic on the IODA fixtures", () => {
  it.each(events.map((e) => [e.id, e] as const))(
    "%s: event window and three earlier weeks",
    (_id, e) => {
      const onset = epoch(e.assumedOnsetUtc);
      for (const z of e.zones) {
        const base = `fixtures/ioda/${e.id}/${z.country}`;
        const nonNull = (r: Record<string, number | null>): Record<string, number> =>
          Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null)) as Record<
            string,
            number
          >;
        expect(ratios(`${base}.json`, onset), `${e.id} ${z.country}`).toEqual(
          nonNull(z.observatoryMinOverNormal),
        );
        for (const k of [1, 2, 3]) {
          expect(
            ratios(`${base}.minus${k}w.json`, onset - k * 604800),
            `${e.id} ${z.country} -${k}w`,
          ).toEqual(nonNull(z.observatoryNormalWeeks[`minus${k}w`] ?? {}));
        }
      }
    },
  );
});

describe.skipIf(!ripestat)("routing statistic on the RIPEstat fixtures", () => {
  it.each(events.map((e) => [e.id, e] as const))("%s: v4Prefixes and originNetworks", (_id, e) => {
    for (const z of e.zones) {
      const stats = (
        readJson(`fixtures/ripestat/${e.id}/${z.country}.json`) as {
          data: {
            stats: {
              timeline: { starttime: string }[];
              v4_prefixes_ris?: number | null;
              asns_ris?: number | null;
            }[];
          };
        }
      ).data.stats;
      const points = (key: "v4_prefixes_ris" | "asns_ris"): RoutingPoint[] =>
        stats.map((s) => ({
          t: epoch(`${(s.timeline[0] as { starttime: string }).starttime}Z`),
          v: s[key] ?? null,
        }));
      expect(
        routingStatistic(points("v4_prefixes_ris"), points("asns_ris"), epoch(e.assumedOnsetUtc)),
        `${e.id} ${z.country}`,
      ).toEqual(z.routingMinOverNormal);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Heartbeat, grid and frequency statistics against reference/iberia-witnesses.json (Req 8, 9, 34)
// ---------------------------------------------------------------------------------------------

interface WitnessHeartbeat {
  zones: Record<string, HeartbeatStatistic>;
}
interface WitnessGrid {
  medianBefore: number;
  minAfter: number;
  minOverNormal: number | null;
  missingAfter: number;
}
const witnesses = readJson("reference/iberia-witnesses.json") as {
  generated: { assumedOnsetUtc: string };
  sensorCommunity: WitnessHeartbeat;
  wspr: WitnessHeartbeat;
  energyCharts: {
    zone: string;
    series: Record<string, WitnessGrid>;
    frequency: { minHz: number; minAtUtc: number; secondsFromOnset: number; medianHz: number };
  };
  redElectrica: { zone: string; realDemand: WitnessGrid };
};
const IBERIA_ONSET = epoch(witnesses.generated.assumedOnsetUtc);
const within = (got: number | null, want: number | null, label: string): void => {
  if (want === null || got === null) return void expect(got, label).toBe(want);
  expect(Math.abs(got - want), label).toBeLessThanOrEqual(0.02);
};

/** METHOD.md steps 1 to 3: the device is `device(row)`, its zone is its region or its country. */
function heartbeatZones(
  devices: { id: string; zone: string }[],
  reports: HeartbeatReportRow[],
): Map<string, HeartbeatStatistic> {
  const zoneOf = new Map<string, string>();
  const count = new Map<string, Set<string>>();
  for (const d of devices) {
    if (!zoneOf.has(d.id)) zoneOf.set(d.id, d.zone); // a location takes the zone of its sensors
  }
  for (const [id, zone] of zoneOf) count.set(zone, (count.get(zone) ?? new Set()).add(id));
  const byZone = new Map<string, HeartbeatReportRow[]>();
  for (const r of reports) {
    const zone = zoneOf.get(r.deviceId);
    if (zone !== undefined) byZone.set(zone, [...(byZone.get(zone) ?? []), r]);
  }
  return new Map(
    [...count].map(([zone, ids]) => [
      zone,
      heartbeatStatistic(byZone.get(zone) ?? [], ids.size, IBERIA_ONSET),
    ]),
  );
}

describe("heartbeat statistic on the Sensor.Community and WSPR fixtures", () => {
  it("Sensor.Community: devices are locations, zones are region or country", () => {
    const sensors = readGz("fixtures/sensor-community/iberia/sensors.json.gz") as {
      sensor_id: number;
      location: number;
      country: string;
      region: string | null;
    }[];
    const location = new Map(sensors.map((s) => [s.sensor_id, String(s.location)]));
    const reports = (
      readGz("fixtures/sensor-community/iberia/reports.json.gz") as {
        sensor_id: number;
        timestamp: number;
      }[]
    ).flatMap((r) => {
      const deviceId = location.get(r.sensor_id);
      return deviceId === undefined ? [] : [{ deviceId, t: r.timestamp }];
    });
    const got = heartbeatZones(
      sensors.map((s) => ({ id: String(s.location), zone: s.region ?? s.country })),
      reports,
    );
    for (const [zone, want] of Object.entries(witnesses.sensorCommunity.zones)) {
      const g = got.get(zone) as HeartbeatStatistic;
      expect(g.devices, zone).toBe(want.devices);
      expect(g.reportingBefore, zone).toBe(want.reportingBefore);
      expect(g.reportingAfter, zone).toBe(want.reportingAfter);
      within(g.silentShare, want.silentShare, `${zone} silentShare`);
      expect(g.medianLastReportOffsetSeconds, zone).toBe(want.medianLastReportOffsetSeconds);
    }
  });

  it("WSPR: devices are receivers", () => {
    const receivers = readGz("fixtures/wspr/iberia/receivers.json.gz") as {
      rx: string;
      country: string;
      region: string | null;
    }[];
    const reports = (
      readGz("fixtures/wspr/iberia/reports.json.gz") as { rx: string; timestamp: number }[]
    ).map((r) => ({ deviceId: r.rx, t: r.timestamp }));
    const got = heartbeatZones(
      receivers.map((r) => ({ id: r.rx, zone: r.region ?? r.country })),
      reports,
    );
    for (const [zone, want] of Object.entries(witnesses.wspr.zones)) {
      const g = got.get(zone) as HeartbeatStatistic;
      expect(g.devices, zone).toBe(want.devices);
      expect(g.reportingBefore, zone).toBe(want.reportingBefore);
      expect(g.reportingAfter, zone).toBe(want.reportingAfter);
      within(g.silentShare, want.silentShare, `${zone} silentShare`);
      expect(g.medianLastReportOffsetSeconds, zone).toBe(want.medianLastReportOffsetSeconds);
    }
  });
});

function sameGrid(got: GridStatistic, want: WitnessGrid, label: string): void {
  expect(got.medianBefore, `${label} medianBefore`).toBe(want.medianBefore);
  expect(got.minAfter, `${label} minAfter`).toBe(want.minAfter);
  within(got.minOverNormal, want.minOverNormal, `${label} minOverNormal`);
  expect(got.missingAfter, `${label} missingAfter`).toBe(want.missingAfter);
}

describe("grid and frequency statistics on the energy-charts and Red Eléctrica fixtures", () => {
  const power = readJson("fixtures/energy-charts/iberia/public_power.es.json") as {
    unix_seconds: number[];
    production_types: { name: string; data: (number | null)[] }[];
  };
  const seriesPoints = (name: string): GridPoint[] => {
    const s = power.production_types.find((p) => p.name === name);
    return power.unix_seconds.map((t, i) => ({ t, v: s?.data[i] ?? null }));
  };

  it("energy-charts series are matched by name", () => {
    for (const name of ENERGY_CHARTS_SERIES) {
      const want = witnesses.energyCharts.series[name] as WitnessGrid;
      sameGrid(gridStatistic(seriesPoints(name), IBERIA_ONSET), want, name);
    }
  });

  it("frequency: minimum, first second, seconds from onset and median", () => {
    const f = readJson("fixtures/energy-charts/iberia/frequency.json") as {
      unix_seconds: number[];
      data: (number | null)[];
    };
    const got = frequencyStatistic(
      f.unix_seconds.map((t, i) => ({ t, v: f.data[i] ?? null })),
      IBERIA_ONSET,
    );
    const want = witnesses.energyCharts.frequency;
    expect(got?.minAtUtc).toBe(want.minAtUtc);
    expect(got?.secondsFromOnset).toBe(want.secondsFromOnset);
    expect(got?.minHz).toBe(want.minHz);
    expect(got?.medianHz).toBe(want.medianHz);
  });

  it("Red Eléctrica `real` demand is taken as published", () => {
    const ree = readJson("fixtures/ree/iberia/demand.json") as {
      values: { timestamp: number; real: number | null }[];
    };
    const got = gridStatistic(
      ree.values.map((r) => ({ t: r.timestamp, v: r.real })),
      IBERIA_ONSET,
    );
    sameGrid(got, witnesses.redElectrica.realDemand, "redElectrica.realDemand");
    expect(flattenRedElectrica("ES", got).map((f) => f.name)).toContain(
      "ES.redElectrica.realDemand.minAfter",
    );
  });

  it("flatten gives every name the lab lists for the Iberian witnesses", () => {
    const names = [
      ...flattenHeartbeat("wspr", new Map(Object.entries(witnesses.wspr.zones))),
      ...flattenEnergyCharts(
        "ES",
        new Map(
          Object.entries(witnesses.energyCharts.series).map(([n]) => [n, gridStatistic([], 0)]),
        ),
        null,
      ),
    ].map((f) => f.name);
    expect(names).toContain("FR.wspr.medianLastReportOffsetSeconds");
    expect(names).toContain("ES.energyCharts.series.Wind onshore.minOverNormal");
    expect(names).toContain("ES.energyCharts.frequency.medianHz");
  });
});
