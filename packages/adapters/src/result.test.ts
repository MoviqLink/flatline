import { describe, expect, it } from "vitest";
import {
  createSkipCounter,
  failure,
  malformed,
  readInput,
  sourceError,
  unexpectedShape,
} from "./result.js";

describe("skip counter", () => {
  it("reports zeros when nothing was read", () => {
    expect(createSkipCounter().report()).toEqual({ read: 0, kept: 0, skipped: 0, byReason: {} });
  });

  it("gives read = kept + skipped after mixed calls", () => {
    const c = createSkipCounter();
    c.keep();
    c.skip("no_country");
    c.keep();
    c.skip("duplicate_device");
    c.skip("no_country");
    c.keep();
    const r = c.report();
    expect(r.kept).toBe(3);
    expect(r.skipped).toBe(3);
    expect(r.read).toBe(6);
    expect(r.read).toBe(r.kept + r.skipped);
  });

  it("makes byReason sum to skipped", () => {
    const c = createSkipCounter();
    c.skip("a");
    c.skip("b");
    c.skip("a");
    c.keep();
    const r = c.report();
    expect(r.byReason).toEqual({ a: 2, b: 1 });
    const sum = Object.values(r.byReason).reduce((s, n) => s + n, 0);
    expect(sum).toBe(r.skipped);
  });
});

describe("readInput", () => {
  it("parses valid JSON text", () => {
    expect(readInput('{"a":[1,2,null]}')).toEqual({ ok: true, value: { a: [1, 2, null] } });
  });

  it("passes a non-string value through unchanged", () => {
    const value = { objects: [] };
    const r = readInput(value);
    expect(r).toEqual({ ok: true, value });
    expect(r.ok && r.value).toBe(value);
    expect(readInput(null)).toEqual({ ok: true, value: null });
  });

  it("returns malformed for text cut mid-token", () => {
    for (const text of ['{"a":[1,2', '{"a":"unterminat', '{"a":tru', '{"a":']) {
      const r = readInput(text);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("malformed");
    }
  });

  it("returns malformed for an empty string", () => {
    const r = readInput("");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("malformed");
  });

  it("returns malformed for non-JSON text", () => {
    const r = readInput("<html>Service unavailable</html>");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("malformed");
  });

  it("does not throw on any of these inputs", () => {
    for (const input of ["", "{", "nope", '{"a":1}', 42, undefined, null, [], Symbol("x")]) {
      expect(() => readInput(input)).not.toThrow();
    }
  });
});

describe("failure values", () => {
  it("carry the code and message and no witness field", () => {
    const cases = [
      failure("malformed", "m"),
      malformed("m"),
      unexpectedShape("u"),
      sourceError("s"),
      readInput("{"),
    ];
    for (const f of cases) {
      expect(f.ok).toBe(false);
      expect("witness" in f).toBe(false);
      expect("skipReport" in f).toBe(false);
    }
    expect(unexpectedShape("u")).toEqual({
      ok: false,
      error: { code: "unexpected_shape", message: "u" },
    });
    expect(sourceError("s").error.code).toBe("source_error");
  });
});
