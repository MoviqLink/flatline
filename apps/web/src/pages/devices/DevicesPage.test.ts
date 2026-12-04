import { monitorPresence, readMonitorCountry } from "./monitor-reading.js";
import { readAtlasIndex } from "./world-atlas-data.js";
import { defaultArchiveTime, exactObservationTime } from "./territory-observations.js";
import { connectComponents } from "./territory-bridges.js";
import { proximityLinks } from "./territory-neighbours.js";
import { archiveTime, presenceAt } from "./territory-layout.js";
import { coincidenceGroups } from "./territory-coincidence.js";
import { connectionFrames } from "./territory-intervals.js";
import { countryHasRemoteAreas, territoryExtent } from "./territory-extent.js";

import { readTerritory } from "./territory-data.js";
import { viewTransform } from "./territory-camera.js";
import { publicAirports } from "../../map/public-airports.js";
import { describe, expect, it } from "vitest";
import { stateWith } from "../../test-support/live-state.js";
import { areaFrames, change, nearbyLinks } from "./area-network.js";
import { iberiaTestBundle } from "../../test-support/iberia-test-bundle.js";

describe("nearby area comparisons", () => {
  it("draws local neighbours, preserves a measured zero and withholds a missing comparison", () => {
    const cell = {
      cellId: "A",
      zone: "ES",
      lat: 40,
      lon: -4,
      cellSizeKm: 100,
      count: 6,
      family: "ripe-atlas-probes",
    };
    expect(
      nearbyLinks([cell, { ...cell, cellId: "B", lon: -3 }, { ...cell, cellId: "C", lat: 60 }]),
    ).toEqual([[0, 1]]);
    expect(change(0, 6)).toBe("lower");
    expect(change(undefined, 6)).toBe("unknown");
    const bin = iberiaTestBundle.bins.at(-1)!;
    const sample = iberiaTestBundle.results["ES"]![String(bin)]!;
    const bundle = {
      ...iberiaTestBundle,
      results: {
        ES: {
          [bin]: { ...sample, witnesses: { ...sample.witnesses, used: ["ripe-atlas-probes"] } },
        },
      },
      beaconCells: {
        [bin]: [cell, { ...cell, cellId: "B", count: 2 }, { ...cell, cellId: "C", zone: null }],
      },
    };
    expect(areaFrames(bundle, "ES").cells.map((c) => c.cellId)).toEqual(["A"]);
  });
});

it("takes legitimate airport points only from the public station family", () => {
  const state = stateWith(["none"]);
  const zone = Object.keys(state.zones)[0] as string;
  const site = {
    station: "LEMD",
    zone,
    latitude: 40.47,
    longitude: -3.56,
    lastReportAt: Date.parse(state.reading.generatedAt) / 1000 - 300,
  };
  Object.assign(state.devices, {
    "awc-metar": { publicSites: [site, { ...site, station: "FAKE", latitude: 100 }] },
    opensensemap: { publicSites: [{ ...site, station: "HOME" }] },
  });
  expect(publicAirports(state)).toEqual([site]);
});

describe("the country device network", () => {
  it("finds the nearest same-layer pins across the date line and keeps a distant fallback", () => {
    const points = [179, -179, 179, -177, 150].map((longitude) => ({ longitude, latitude: 0 }));
    const layers = ["probe", "probe", "probe", "cell", "probe"];
    const links = proximityLinks(points, (i) => layers[i]!, 3, 250);
    expect(links).toEqual(
      expect.arrayContaining([
        [0, 1, expect.closeTo(222.4, 0)],
        [1, 2, expect.closeTo(222.4, 0)],
        [0, 4, expect.any(Number)],
      ]),
    );
    expect(links.every(([a, b]) => layers[a] === layers[b])).toBe(true);
    expect(links.some(([a, b]) => a === 0 && b === 2)).toBe(false);
  });

  it("separates five-minute events, uses historic positions and preserves missing statuses", () => {
    const day = Date.UTC(2026, 11, 1) / 1000;
    const before = day + 300;
    const after = day + 600;
    const cutoff = day + 900;
    const station = (id: string, longitude: number, dropped = true) => ({
      id,
      sourceId: "ripe-atlas",
      family: "ripe-atlas-probe",
      latitude: 50,
      longitude: longitude + 1,
      locationPrecision: "published-probe",
      precisionKm: null,
      lastObservedAt: after,
      observations: [
        { observedAt: day, timePrecision: "day", metrics: { inventoryConnected: 0 } },
        {
          observedAt: before,
          status: "reporting",
          metrics: { atlasConnected: 1 },
          position: { latitude: 50, longitude },
          archiveWindow: { startAt: day, endAt: cutoff },
        },
        ...(dropped
          ? [
              {
                observedAt: after,
                status: "quiet",
                metrics: { atlasConnected: 0 },
                position: { latitude: 50, longitude },
                archiveWindow: { startAt: day, endAt: cutoff },
              },
            ]
          : []),
      ],
    });
    const data = readTerritory(
      {
        schemaVersion: 1,
        countryCode: "DE",
        cutoffAt: cutoff,
        sources: [{ id: "ripe-atlas", label: "RIPE Atlas" }],
        nodes: [station("A", 9), station("B", 9.1), station("C", 9.2, false), station("D", 10)],
      },
      "DE",
    );
    const nodes = data!.nodes;
    expect(archiveTime(nodes, day)).toBe("2026-12-01 UTC");
    expect(defaultArchiveTime(nodes[0], [day, after])).toBe(day);
    expect(exactObservationTime(nodes[0], day)).toBeNull();
    expect(exactObservationTime(nodes[0], after)).toBe(after);
    expect(presenceAt(nodes[0]!, day)).toBe("unknown");
    const [opening, closing] = connectionFrames(nodes, cutoff);
    expect(opening?.events).toBe(4);
    expect(closing?.states.has(2)).toBe(false);
    expect(closing?.positions.get(2)?.longitude).toBe(9.2);
    const historic = nodes.map((node, i) => ({ ...node, ...closing!.positions.get(i)! }));
    expect(coincidenceGroups(historic, closing!.dropped)).toEqual([[0, 1]]);
    expect(readTerritory({ ...data, schemaVersion: 1, countryCode: "DE" }, "AT")).toBeNull();
  });

  it("centres an offshore device only when requested and keeps a whole-country view available", () => {
    const mainland = {
      properties: { iso2: "PT", name: "Portugal" },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-10, 36],
            [-6, 36],
            [-6, 42],
            [-10, 42],
            [-10, 36],
          ],
        ],
      },
    };
    const island = { longitude: -27, latitude: 38 };
    expect(countryHasRemoteAreas(mainland, [island])).toBe(true);
    expect(territoryExtent(mainland, [island], false, null)?.w).toBe(-10);
    expect(territoryExtent(mainland, [island], true, null)?.w).toBe(-27);
    expect(territoryExtent(mainland, [island], false, island)?.w).toBeLessThan(-27);
  });

  it("connects the geographic display across families and includes collocated records", () => {
    const points = [0, 0, 1, 2, 50, 179].map((longitude) => ({ longitude, latitude: 0 }));
    const completed = connectComponents(points, [
      [0, 2, 111.2],
      [1, 2, 111.2],
      [4, 5, 14344],
    ]);
    expect(completed.filter(([, , , bridge]) => bridge)).toHaveLength(2);
    const visited = new Set([0]);
    let changed = true;
    while (changed) {
      const size = visited.size;
      for (const [a, b] of completed) {
        if (visited.has(a)) visited.add(b);
        if (visited.has(b)) visited.add(a);
      }
      changed = visited.size > size;
    }
    expect(visited.size).toBe(points.length);
  });

  it("pans and tilts both the ground and its projected points", () => {
    const initial = viewTransform(0, 0, 1, { x: 0, y: 0 });
    const angled = viewTransform(15, 55, 1.2, { x: 40, y: 10 });
    expect(initial.place([220, 200])).toEqual([220, 200]);
    expect(angled.place([220, 200])).not.toEqual(initial.place([220, 200]));
    expect(angled.rise).toBeGreaterThan(0);
    expect(initial.rise).toBe(0);
  });
});

it("only counts individual probe, station and sensor locations on the world atlas", () => {
  const cutoffAt = 1796328000;
  const atlas = readAtlasIndex({
    schemaVersion: 1,
    cutoffAt,
    countries: [
      {
        countryCode: "DE",
        probeCount: 12,
        stationCount: 2,
        sensorCount: 4,
        cellCount: 22,
        nodeCount: 40,
      },
      {
        countryCode: "PT",
        probeCount: 0,
        stationCount: 0,
        sensorCount: 0,
        cellCount: 9,
        nodeCount: 9,
      },
      { countryCode: "AT", nodeCount: 73 },
      { countryCode: "../FR", probeCount: 1, stationCount: 1, sensorCount: 1 },
    ],
  });
  expect(atlas).toEqual({
    cutoffAt,
    countries: [
      { countryCode: "DE", individuals: 18 },
      { countryCode: "PT", individuals: 0 },
      { countryCode: "AT", individuals: null },
    ],
  });
});

it("takes the monitor's validity and explicit connectivity states rather than inferring missing readings", () => {
  const row = {
    sourceId: "ripe-atlas",
    family: "ripe-atlas-probe",
    latitude: 48,
    longitude: 16,
    observedAt: 100,
    validUntil: 130,
  };
  const raw = {
    countryCode: "AT",
    mode: "live",
    generatedAt: 110,
    nodes: {
      connected: { ...row, state: "connected" },
      disconnected: { ...row, state: "disconnected" },
      future: { ...row, observedAt: 115, state: "connected" },
      noPosition: { ...row, latitude: null },
      radio: { ...row, sourceId: "wspr" },
    },
  };
  const reading = readMonitorCountry(raw, "AT");
  expect(reading.nodes.map((node) => node.id)).toEqual(["connected", "disconnected", "future"]);
  expect(monitorPresence(reading, 110)).toEqual(["reporting", "quiet", "unknown"]);
  expect(monitorPresence(reading, 130)).toEqual(["unknown", "unknown", "unknown"]);
  expect(monitorPresence(readMonitorCountry({ ...raw, mode: "paused" }, "AT"), 110)).toEqual([
    "unknown",
    "unknown",
    "unknown",
  ]);
  expect(() => readMonitorCountry(raw, "DE")).toThrow("Invalid country monitor reading");
});
