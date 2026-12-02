/// <reference types="node" />
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findEntry, lookupSignal, WITNESS_REGISTRY } from "./witness-registry.js";

const REQUIRED_IDS = [
  "ripe-atlas",
  "ioda",
  "ripestat",
  "sensor-community",
  "wspr",
  "energy-charts",
  "ree",
] as const;

const EXPECTED_CREDIT_LINES: Record<(typeof REQUIRED_IDS)[number], string> = {
  "ripe-atlas": "Data: RIPE Atlas (RIPE NCC)",
  ioda: "Data: IODA, Georgia Institute of Technology",
  ripestat: "Data: RIPEstat (RIPE NCC)",
  "sensor-community": "Data: Sensor.Community (DbCL 1.0 / ODbL)",
  wspr: "Data: wspr.live, from WSPRnet reports",
  "energy-charts": "Data: energy-charts.info",
  ree: "Source: Red Eléctrica de España. Last updated <date>",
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
