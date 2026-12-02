import { describe, expect, it } from "vitest";
import {
  T1020,
  T1035,
  T1235,
  bytes,
  closedEpisode,
  enc,
  interval,
  recovering,
  utf8,
} from "./test-support/encode-helpers.js";
import { BIN_1035, fact, makeResult } from "./test-support/zone-result-fixture.js";

describe("long line examples of the design", () => {
  it("L1: confirmed electrical, live, 94 bytes", () => {
    const segs = ["FL1", "ES", T1035, "CONFIRMED", "KIND=ELECTRICAL", "P0.93", "D0.15"];
    segs.push("I0.11-0.19", "B3", `SINCE=${T1020}`);
    const line = enc(makeResult(), "long");
    expect(line).toBe(segs.join(" "));
    expect(bytes(segs)).toBe(94);
    expect(utf8(line)).toBe(94);
  });

  it("L2: recorded, recovering, 105 bytes", () => {
    const segs = ["FL1.REC", "ES", T1235, "CONFIRMED", "KIND=ELECTRICAL", "P0.64", "D0.07"];
    segs.push("I0.04-0.10", "B3", `SINCE=${T1020}`, "EASING");
    const line = enc(recovering(), "long", "recorded");
    expect(line).toBe(segs.join(" "));
    expect(bytes(segs)).toBe(105);
    expect(utf8(line)).toBe(105);
  });

  it("worst case: XX-999, both marks, UNDETERMINED, B12, 116 bytes", () => {
    const r = recovering({
      zone: "XX-999",
      bin: BIN_1035,
      kind: "undetermined",
      provisional: true,
      supportingBlocks: Array.from({ length: 12 }, (_, i) => `b${i}`),
    });
    const segs = ["FL1.SIM.PRV", "XX-999", T1035, "CONFIRMED", "KIND=UNDETERMINED", "P0.64"];
    segs.push("D0.07", "I0.04-0.10", "B12", `SINCE=${T1020}`, "EASING");
    const line = enc(r, "long", "simulation");
    expect(line).toBe(segs.join(" "));
    expect(bytes(segs)).toBe(116);
    expect(utf8(line)).toBe(116);
  });
});

describe("short line examples of the design", () => {
  it("S1: 57 bytes, nothing dropped", () => {
    const segs = ["FL1", "ES", T1035, "CONFIRMED", "EL", "P0.93", "D0.15", "I0.11-0.19"];
    expect(enc(makeResult(), "short")).toBe(segs.join(" "));
    expect(bytes(segs)).toBe(57);
  });

  it("S2: 68 bytes before, 57 after the interval is dropped", () => {
    const full = ["FL1.REC", "ES", T1235, "CONFIRMED", "EL", "P0.64", "D0.07"];
    full.push("I0.04-0.10", "EASING");
    const kept = full.filter((s) => !s.startsWith("I"));
    expect(bytes(full)).toBe(68);
    expect(bytes(kept)).toBe(57);
    expect(enc(recovering(), "short", "recorded")).toBe(kept.join(" "));
  });

  it("S3: watch, no kind, 50 bytes", () => {
    const segs = ["FL1", "ES", "20250428T1025Z", "WATCH", "P0.58", "D0.04", "I0.01-0.09"];
    const r = makeResult({
      bin: Date.UTC(2025, 3, 28, 10, 25) / 1000,
      level: "watch",
      kind: null,
      pOutage: fact(0.58, "probability"),
      episode: closedEpisode,
      fusedDarkShare: fact(0.04),
      fusedDarkShareInterval: interval(0.01, 0.09),
    });
    expect(enc(r, "short")).toBe(segs.join(" "));
    expect(bytes(segs)).toBe(50);
  });

  it("S4: no witnesses, level none, 42 bytes", () => {
    const segs = ["FL1", "ES", T1035, "NONE", "P0.00", "NOWITNESS"];
    const r = makeResult({
      level: "none",
      kind: null,
      pOutage: fact(0, "probability"),
      episode: closedEpisode,
      note: "No witnesses here",
    });
    expect(enc(r, "short")).toBe(segs.join(" "));
    expect(bytes(segs)).toBe(42);
  });
});

describe("marks", () => {
  it("writes a provisional mark, and different replay marks, in both sizes", () => {
    for (const size of ["long", "short"] as const) {
      expect(enc(makeResult({ provisional: true }), size).split(" ")[0]).toBe("FL1.PRV");
      expect(enc(makeResult(), size, "recorded").split(" ")[0]).toBe("FL1.REC");
      expect(enc(makeResult(), size, "simulation").split(" ")[0]).toBe("FL1.SIM");
    }
  });
});
