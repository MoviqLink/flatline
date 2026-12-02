import { describe, expect, it } from "vitest";
import { isConnectionLog, isConnectionRecord, isProbe, isProbeArchive } from "./guards.js";

const probe = { id: 1, country_code: "NL", asn_v4: 206238, status_name: "Connected" };
const record = { timestamp: 1745836999, prb_id: 60589, event: "disconnect", asn: 209910 };

describe("isProbeArchive", () => {
  it("accepts a minimal valid archive", () => {
    expect(isProbeArchive({ meta: { day: "20250428" }, objects: [probe] })).toBe(true);
    expect(isProbeArchive({ meta: {}, objects: [] })).toBe(true);
  });
  it("rejects a missing objects", () => {
    expect(isProbeArchive({ meta: {} })).toBe(false);
  });
  it("rejects a non-array objects", () => {
    expect(isProbeArchive({ meta: {}, objects: { a: 1 } })).toBe(false);
    expect(isProbeArchive({ meta: {}, objects: "x" })).toBe(false);
  });
  it("rejects non-objects", () => {
    expect(isProbeArchive(null)).toBe(false);
    expect(isProbeArchive([])).toBe(false);
  });
});

describe("isProbe", () => {
  it("accepts a probe with null or missing optional fields", () => {
    expect(isProbe(probe)).toBe(true);
    expect(isProbe({ id: 2, country_code: null, asn_v4: null, latitude: null })).toBe(true);
    expect(isProbe({ id: 3 })).toBe(true);
  });
  it("rejects a wrongly typed field", () => {
    expect(isProbe({ ...probe, id: "1" })).toBe(false);
    expect(isProbe({ ...probe, country_code: 5 })).toBe(false);
    expect(isProbe({ ...probe, latitude: "52.3" })).toBe(false);
  });
});

describe("isConnectionLog", () => {
  it("accepts a bare array", () => {
    expect(isConnectionLog([record])).toBe(true);
    expect(isConnectionLog([])).toBe(true);
  });
  it("rejects a non-array log", () => {
    expect(isConnectionLog({ objects: [record] })).toBe(false);
    expect(isConnectionLog(null)).toBe(false);
  });
});

describe("isConnectionRecord", () => {
  it("accepts a valid record, including a null asn", () => {
    expect(isConnectionRecord(record)).toBe(true);
    expect(isConnectionRecord({ ...record, event: "connect", asn: null })).toBe(true);
  });
  it("rejects a record with a wrongly typed field", () => {
    expect(isConnectionRecord({ ...record, timestamp: "1745836999" })).toBe(false);
    expect(isConnectionRecord({ ...record, prb_id: null })).toBe(false);
    expect(isConnectionRecord({ ...record, event: 1 })).toBe(false);
    expect(isConnectionRecord({ ...record, asn: "209910" })).toBe(false);
  });
  it("rejects a record with a missing field", () => {
    const { prb_id, event, timestamp } = record;
    expect(isConnectionRecord({ prb_id, event, timestamp })).toBe(false);
  });
});
