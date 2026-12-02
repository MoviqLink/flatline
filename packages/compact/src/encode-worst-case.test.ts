import { describe, expect, it } from "vitest";
import {
  T1035,
  bytes,
  closedEpisode,
  enc,
  interval,
  recovering,
  utf8,
} from "./test-support/encode-helpers.js";
import { BIN_1035, fact } from "./test-support/zone-result-fixture.js";

/** Requirement 3.8 and 3.9: zone XX-999, both marks, confirmed, EL, recovering. */
const worst = recovering({
  zone: "XX-999",
  bin: BIN_1035,
  provisional: true,
  pOutage: fact(1, "probability"),
  fusedDarkShare: fact(0.15),
  fusedDarkShareInterval: interval(0.11, 0.19),
});
const head = ["FL1.SIM.PRV", "XX-999", T1035, "CONFIRMED", "EL", "P1.00"];
const segs = [...head, "D0.15", "I0.11-0.19", "EASING"];

describe("worst-case short series", () => {
  it("counts 76, 65, 58 and 52 bytes, and returns the 65-byte line", () => {
    const noInterval = segs.filter((s) => !s.startsWith("I"));
    const noEasing = noInterval.filter((s) => s !== "EASING");
    const noShare = noEasing.filter((s) => !s.startsWith("D"));
    expect([bytes(segs), bytes(noInterval), bytes(noEasing), bytes(noShare)]).toEqual([
      76, 65, 58, 52,
    ]);
    const line = enc(worst, "short", "simulation");
    expect(line).toBe(noInterval.join(" "));
    expect(utf8(line)).toBe(65);
  });

  it("with the no-witness mark: 69 bytes full, returns the 62-byte line without EASING", () => {
    const full = [...head, "NOWITNESS", "EASING"];
    const kept = full.filter((s) => s !== "EASING");
    expect([bytes(full), bytes(kept)]).toEqual([69, 62]);
    const line = enc({ ...worst, note: "No witnesses here" }, "short", "simulation");
    expect(line).toBe(kept.join(" "));
    expect(line).toContain("NOWITNESS");
  });

  it("with an unbounded lower bound: 73 bytes full, 65 after the first drop", () => {
    const full = [...head, "D0.15", "IU-0.19", "EASING"];
    const afterDrop = full.filter((s) => !s.startsWith("I"));
    expect([bytes(full), bytes(afterDrop)]).toEqual([73, 65]);
    const r = { ...worst, fusedDarkShareInterval: interval(null, 0.19) };
    expect(enc(r, "short", "simulation")).toBe(afterDrop.join(" "));
  });

  it("keeps the unbounded interval when the line fits without EASING", () => {
    const r = { ...worst, fusedDarkShareInterval: interval(null, 0.19), episode: closedEpisode };
    const kept = [...head, "D0.15", "IU-0.19"];
    expect(bytes(kept)).toBe(66);
    expect(enc(r, "short", "simulation")).toBe(kept.join(" "));
  });
});
