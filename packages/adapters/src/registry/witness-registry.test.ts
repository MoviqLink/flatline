/// <reference types="node" />
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  FAMILY_DECLARATIONS,
  findEntry,
  lookupSignal,
  WITNESS_REGISTRY,
  type FamilyId,
} from "./witness-registry.js";

const REQUIRED_IDS = [
  "ripe-atlas",
  "ioda",
  "ripestat",
  "sensor-community",
  "wspr",
  "energy-charts",
  "ree",
  "rte",
  "elexon",
] as const;

const EXPECTED_CREDIT_LINES: Record<(typeof REQUIRED_IDS)[number], string> = {
  "ripe-atlas": "Data: RIPE Atlas (RIPE NCC)",
  ioda: "Data: IODA, Georgia Institute of Technology",
  ripestat: "Data: RIPEstat (RIPE NCC)",
  "sensor-community": "Data: Sensor.Community (DbCL 1.0 / ODbL)",
  wspr: "Data: wspr.live, from WSPRnet reports",
  "energy-charts": "Data: energy-charts.info",
  ree: "Source: Red Eléctrica de España. Last updated <date>",
  rte: "Source: RTE, ODRE. Last updated <date>",
  elexon: "Contains BMRS data © Elexon Limited copyright and database right <year>",
};

const SOURCES_MD = readFileSync(
  fileURLToPath(new URL("../../../../docs/SOURCES.md", import.meta.url)),
  "utf8",
);

describe("WITNESS_REGISTRY", () => {
  it("has each required id exactly once and no others", () => {
    const ids = WITNESS_REGISTRY.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...REQUIRED_IDS].sort());
  });

  it("sets storable true for ripe-atlas and false for ioda and ripestat", () => {
    expect(findEntry("ripe-atlas")?.storable).toBe(true);
    expect(findEntry("ioda")?.storable).toBe(false);
    expect(findEntry("ripestat")?.storable).toBe(false);
  });

  it.each(REQUIRED_IDS)("credit line of %s is exact and appears in docs/SOURCES.md", (id) => {
    const line = EXPECTED_CREDIT_LINES[id];
    expect(findEntry(id)?.creditLine).toBe(line);
    expect(SOURCES_MD).toContain(`| ${line} |`);
  });

  it("has a positive integer maxAgeSeconds on every entry", () => {
    for (const entry of WITNESS_REGISTRY) {
      expect(Number.isInteger(entry.maxAgeSeconds)).toBe(true);
      expect(entry.maxAgeSeconds).toBeGreaterThan(0);
    }
  });

  it("has a non-empty signals list on every entry", () => {
    for (const entry of WITNESS_REGISTRY) {
      expect(entry.signals.length).toBeGreaterThan(0);
    }
  });

  it("gives every signal a non-empty family", () => {
    for (const entry of WITNESS_REGISTRY) {
      for (const s of entry.signals) {
        expect(s.family.length).toBeGreaterThan(0);
        expect(lookupSignal(entry.id, s.signal)).toEqual(s);
      }
    }
  });

  it("shares one routing family between ioda bgp and the ripestat signals", () => {
    const bgp = lookupSignal("ioda", "bgp");
    expect(bgp).toBeDefined();
    const ripestatSignals = ["v4_prefixes_ris", "v6_prefixes_ris", "asns_ris"];
    for (const name of ripestatSignals) {
      expect(lookupSignal("ripestat", name)?.family).toBe(bgp?.family);
    }
  });

  it("returns undefined for an unknown signal or adapter, never a default family", () => {
    expect(lookupSignal("ioda", "mozilla")).toBeUndefined();
    expect(lookupSignal("ripestat", "bgp")).toBeUndefined();
    expect(lookupSignal("nope", "bgp")).toBeUndefined();
    expect(findEntry("nope")).toBeUndefined();
  });
});

/** Decision 2 of the detection-engine spec: family, block, detects, feeds attribution. */
const DECISION_2: readonly (readonly [FamilyId, string, boolean, boolean])[] = [
  ["ripe-atlas-probes", "atlas", true, false],
  ["ioda-active-probing", "ioda", true, false],
  ["ioda-telescope", "ioda", true, false],
  ["ioda-search-traffic", "ioda", true, false],
  ["routing", "routing", false, true],
  ["citizen-sensors", "citizen-sensors", true, false],
  ["radio", "radio", true, false],
  ["grid", "grid-operator", true, true],
  ["grid-frequency", "grid-frequency", false, true],
];

const allSignals = WITNESS_REGISTRY.flatMap((e) => e.signals.map((s) => ({ adapter: e.id, ...s })));

describe("family declarations", () => {
  it("declares exactly the nine families of Decision 2, with their facts", () => {
    expect(Object.keys(FAMILY_DECLARATIONS).sort()).toEqual(DECISION_2.map((d) => d[0]).sort());
    for (const [family, block, detects, feedsAttribution] of DECISION_2) {
      const d = FAMILY_DECLARATIONS[family];
      expect(d.block).toBe(block);
      expect(d.detects).toBe(detects);
      expect(d.feedsAttribution).toBe(feedsAttribution);
    }
  });

  it("gives every declaration the three mandatory facts, with the right types", () => {
    for (const d of Object.values(FAMILY_DECLARATIONS)) {
      expect(d.block.length).toBeGreaterThan(0);
      expect(typeof d.detects).toBe("boolean");
      expect(typeof d.feedsAttribution).toBe("boolean");
    }
  });

  it("uses every declared family in a signal and declares every family a signal names", () => {
    const used = new Set(allSignals.map((s) => s.family));
    expect([...used].sort()).toEqual(Object.keys(FAMILY_DECLARATIONS).sort());
  });

  it("gives feeds attribution = no to every internet-dependent family", () => {
    const dependent: FamilyId[] = [
      "ripe-atlas-probes",
      "ioda-active-probing",
      "ioda-telescope",
      "ioda-search-traffic",
      "citizen-sensors",
      "radio",
    ];
    for (const f of dependent) expect(FAMILY_DECLARATIONS[f].feedsAttribution).toBe(false);
  });

  it("declares a 300 s baseline slot for radio only; others default to 3600", () => {
    for (const [family, d] of Object.entries(FAMILY_DECLARATIONS)) {
      const slot = d.baselineSlot ?? 3600;
      expect(slot).toBe(family === "radio" ? 300 : 3600);
      expect(3600 % slot).toBe(0);
    }
  });
});

describe("signal flags", () => {
  it("flags only the demand of each grid source as evidence", () => {
    const flagged = allSignals.filter((s) => s.evidence).map((s) => `${s.adapter}/${s.signal}`);
    expect(flagged.sort()).toEqual(["elexon/Load", "energy-charts/Load", "ree/real", "rte/Load"]);
  });

  it("leaves generation by fuel, including the newer production types, display only", () => {
    const fuels = [
      "Nuclear",
      "Solar",
      "Wind onshore",
      "Wind offshore",
      "Fossil gas",
      "Fossil brown coal / lignite",
    ];
    for (const name of fuels) {
      const s = lookupSignal("energy-charts", name);
      expect(s?.family).toBe("grid");
      expect(s?.evidence).toBe(false);
    }
  });

  it("keeps forecast and scheduled in grid without evidence", () => {
    for (const name of ["forecast", "scheduled"]) {
      expect(lookupSignal("ree", name)).toMatchObject({ family: "grid", evidence: false });
    }
  });

  it("puts frequency in grid-frequency, serving a non-empty list of valid zones", () => {
    const f = lookupSignal("energy-charts", "frequency");
    expect(f?.family).toBe("grid-frequency");
    expect(f?.servesZones?.length).toBeGreaterThan(0);
    for (const z of f?.servesZones ?? []) expect(z).toMatch(/^[A-Z]{2}$/);
    expect(new Set(f?.servesZones).size).toBe(f?.servesZones?.length);
    expect(f?.servesZones).toContain("ES");
    expect(allSignals.filter((s) => s.family === "grid-frequency")).toHaveLength(1);
  });
});
