import { describe, expect, it } from "vitest";

import { LABEL, LIMIT_MS, benchmark } from "./benchmark.ts";

describe("the zone update benchmark", () => {
  // A short run: the 5 ms gate itself is checked by `node scripts/validate/benchmark.ts`, because a
  // wall-clock threshold inside a loaded test run would be flaky.
  const r = benchmark({ runs: 40, warmup: 10 });

  it("labels the figure as a Node proxy and not a Worker measurement", () => {
    expect(r.label).toBe(LABEL);
    expect(r.label).toContain("not a Worker measurement");
    expect(r.limitMs).toBe(5);
  });

  it("runs all nine Families and reports a finite median that decides `passes`", () => {
    expect(r.familiesUsed).toBe(9);
    expect(Number.isFinite(r.medianMs)).toBe(true);
    expect(r.medianMs).toBeGreaterThan(0);
    expect(r.passes).toBe(r.medianMs < LIMIT_MS);
    expect(r.runs).toBe(40);
  });
});
