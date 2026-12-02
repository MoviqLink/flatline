import { describe, expect, it } from "vitest";
import { decodeLine } from "./decode-line.js";

const HEAD = "FL1 ES 20250428T1035Z CONFIRMED";
const reasonOf = (line: string): unknown => {
  const r = decodeLine(line);
  return r.ok
    ? "ok"
    : r.field === undefined
      ? { reason: r.reason }
      : { reason: r.reason, field: r.field };
};

describe("decodeLine reasons, one malformed line each", () => {
  it("unknown version", () => {
    expect(reasonOf(`FL2 ES 20250428T1035Z CONFIRMED P0.93`)).toEqual({
      reason: "unknown_version",
    });
  });

  it("byte outside 0x20 to 0x7E", () => {
    expect(reasonOf(`${HEAD} P0.93\u00e9`)).toEqual({ reason: "bad_character" });
    expect(reasonOf(`${HEAD} P0.93\u0007`)).toEqual({ reason: "bad_character" });
  });

  it("line break", () => {
    expect(reasonOf(`${HEAD} P0.93\n`)).toEqual({ reason: "bad_character" });
    expect(reasonOf(`${HEAD}\r\n P0.93`)).toEqual({ reason: "bad_character" });
  });

  it("missing field", () => {
    expect(reasonOf(HEAD)).toEqual({ reason: "missing_field", field: "probability" });
    expect(reasonOf("FL1")).toEqual({ reason: "missing_field", field: "zone" });
  });

  it("repeated field", () => {
    expect(reasonOf(`${HEAD} P0.93 P0.50`)).toEqual({
      reason: "repeated_field",
      field: "probability",
    });
  });

  it("out of order field", () => {
    expect(reasonOf(`${HEAD} P0.93 EASING D0.15`)).toEqual({
      reason: "field_out_of_order",
      field: "darkShare",
    });
    expect(reasonOf(`${HEAD} P0.93 EL`)).toEqual({ reason: "field_out_of_order", field: "kind" });
  });

  it("out of range number", () => {
    expect(reasonOf(`${HEAD} P1.50`)).toEqual({
      reason: "field_out_of_range",
      field: "probability",
    });
    expect(reasonOf(`${HEAD} P0.93 D0.15 I0.11-1.90`)).toEqual({
      reason: "field_out_of_range",
      field: "interval",
    });
  });

  it("never echoes the offending text", () => {
    expect(JSON.stringify(decodeLine("FL1 ZZZZ-secret 20250428T1035Z"))).not.toContain("secret");
  });
});

describe("decodeLine kind and recovering", () => {
  it("short line with a Kind_Code and EASING gives the kind and recovering", () => {
    const r = decodeLine("FL1.REC ES 20250428T1235Z CONFIRMED EL P0.64 D0.07 EASING");
    expect(r.ok && r.fields.kind).toBe("electrical");
    expect(r.ok && r.fields.recovering).toBe(true);
    expect(r.ok && r.fields.origin).toBe("recorded");
    expect(r.ok && r.fields.intervalUpper).toBeNull();
  });

  it("kind word and Kind_Code give the same kind", () => {
    const word = decodeLine(`${HEAD} KIND=INTERNET P0.93 D0.15`);
    const code = decodeLine(`${HEAD} NW P0.93 D0.15`);
    expect(word.ok && word.fields.kind).toBe("internet_disruption");
    expect(code.ok && code.fields.kind).toBe("internet_disruption");
  });

  it("a line with neither gives no kind and recovering false", () => {
    const r = decodeLine("FL1 ES 20250428T1025Z WATCH P0.58 D0.04 I0.01-0.09");
    expect(r.ok && r.fields.kind).toBeNull();
    expect(r.ok && r.fields.recovering).toBe(false);
  });

  it("unbounded lower bound and no-witness mark", () => {
    const iv = decodeLine(`${HEAD} P0.93 D0.15 IU-0.19`);
    expect(iv.ok && iv.fields.intervalLower).toBeNull();
    expect(iv.ok && iv.fields.intervalUpper).toBe(0.19);
    const nw = decodeLine("FL1 ES 20250428T1035Z NONE P0.00 NOWITNESS");
    expect(nw.ok && nw.fields.noWitness).toBe(true);
    expect(nw.ok && nw.fields.darkShare).toBeNull();
  });
});
