import { describe, expect, it } from "vitest";
import {
  adapterError,
  compareValues,
  judge,
  notRun,
  outcomeOf,
  RATIO_TOLERANCE,
} from "./compare.ts";
import type { ComparisonResult } from "./compare.ts";

const none: { requiredMissing: string[]; structural: string[] } = {
  requiredMissing: [],
  structural: [],
};
const pass = judge("a", 1, 1, "exact");
const fail = judge("b", 1, 2, "exact");
const skipped = notRun("c", 1, "exact", ["fixtures/x.json"]);
const broken = adapterError("d", 1, "exact", "fixtures/y.json", "bad payload");

describe("compareValues, exact", () => {
  it("equal counts, seconds, hertz and megawatts match; one unit apart does not", () => {
    expect(compareValues(142, 142, "exact")).toBe(true);
    expect(compareValues(142, 143, "exact")).toBe(false);
    expect(compareValues(49.987, 49.987, "exact")).toBe(true);
    expect(compareValues(49.987, 49.986, "exact")).toBe(false);
  });

  it("does not apply the ratio tolerance", () => {
    expect(compareValues(0.5, 0.51, "exact")).toBe(false);
  });

  it("compares strings, such as window starts and timestamps, character by character", () => {
    expect(compareValues("2025-04-28T10:30:00Z", "2025-04-28T10:30:00Z", "exact")).toBe(true);
    expect(compareValues("2025-04-28T10:30:00Z", "2025-04-28T10:35:00Z", "exact")).toBe(false);
  });

  it("compares lists in order and by length", () => {
    expect(compareValues(["ES", "PT"], ["ES", "PT"], "exact")).toBe(true);
    expect(compareValues(["ES", "PT"], ["PT", "ES"], "exact")).toBe(false);
    expect(compareValues(["ES"], ["ES", "PT"], "exact")).toBe(false);
  });

  it("treats null as equal to null only", () => {
    expect(compareValues(null, null, "exact")).toBe(true);
    expect(compareValues(null, 0, "exact")).toBe(false);
    expect(compareValues(0, null, "exact")).toBe(false);
  });

  it("never matches a value that was not computed", () => {
    expect(compareValues(1, undefined, "exact")).toBe(false);
    expect(compareValues(undefined, undefined, "exact")).toBe(false);
  });
});

describe("compareValues, ratio_0.02", () => {
  it("accepts a difference up to 0.02 and rejects more", () => {
    expect(RATIO_TOLERANCE).toBe(0.02);
    expect(compareValues(0.5, 0.52, "ratio_0.02")).toBe(true);
    expect(compareValues(0.5, 0.48, "ratio_0.02")).toBe(true);
    expect(compareValues(0.5, 0.521, "ratio_0.02")).toBe(false);
  });

  it("accepts two nulls and rejects a null against a number", () => {
    expect(compareValues(null, null, "ratio_0.02")).toBe(true);
    expect(compareValues(null, 0.5, "ratio_0.02")).toBe(false);
  });
});

describe("judge, notRun and adapterError", () => {
  it("records the path, expected and computed value of a mismatch", () => {
    expect(fail).toMatchObject({ path: "b", expected: 1, computed: 2, status: "fail" });
  });

  it("says 'not computed' when nothing was computed", () => {
    expect(judge("p", 1, undefined, "exact").computed).toBe("not computed");
  });

  it("names the absent files of a not-run comparison and never marks it as passed", () => {
    expect(skipped.status).toBe("not_run");
    expect(skipped.detail).toBe("fixtures/x.json");
  });

  it("names the file of an adapter error", () => {
    expect(broken.status).toBe("adapter_error");
    expect(broken.detail).toBe("fixtures/y.json: bad payload");
  });
});

describe("outcomeOf", () => {
  const of = (results: ComparisonResult[], flags = none) => outcomeOf(results, flags);

  it("pass: every comparison passed, exit 0", () => {
    expect(of([pass])).toMatchObject({ result: "pass", exitCode: 0 });
  });

  it("partial: all that ran passed and one is not run, exit 0, not counted as passed", () => {
    const o = of([pass, skipped]);
    expect(o).toMatchObject({ result: "partial", exitCode: 0 });
    expect(o.counts).toEqual({ pass: 1, fail: 0, not_run: 1, adapter_error: 0 });
  });

  it("a mismatch fails with exit 1, and a not-run comparison does not hide it", () => {
    expect(of([pass, fail, skipped])).toMatchObject({ result: "fail", exitCode: 1 });
  });

  it("a committed earlier-week file that is absent fails with exit 1", () => {
    const o = of([pass, skipped], {
      requiredMissing: ["fixtures/ripe-atlas/e/probes.minus1w.json.gz"],
      structural: [],
    });
    expect(o).toMatchObject({ result: "fail", exitCode: 1 });
  });

  it("an adapter error exits 2, apart from a mismatch", () => {
    expect(of([pass, broken])).toMatchObject({ result: "fail", exitCode: 2 });
    expect(of([fail, broken]).exitCode).toBe(2);
    expect(of([broken]).counts).toEqual({ pass: 0, fail: 0, not_run: 0, adapter_error: 1 });
  });

  it("a structural failure exits 2", () => {
    expect(
      of([pass], { requiredMissing: [], structural: ["required fixture absent: x"] }).exitCode,
    ).toBe(2);
  });
});
