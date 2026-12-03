import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fact, kindBundle } from "./provenance-testkit.js";
import { validateReplayBundle } from "./validate.js";

// Property 7: The provenance check works in both directions.
// **Validates: Requirements 11.1, 11.2, 11.3, 11.4**
const slot = fc.constantFrom("expected", "silent");

describe("provenance (Property 7)", () => {
  it("rejects a recorded bundle with any simulated source id", () => {
    fc.assert(
      fc.property(slot, fc.string(), fc.constantFrom("measured", "inferred"), (s, tail, c) => {
        const b = kindBundle("recorded");
        b["familyCounts"]["0"].f[s] = fact(["probes", `simulation:${tail}`], c);
        expect(validateReplayBundle(b)).toEqual({ ok: false, path: `familyCounts.0.f.${s}` });
      }),
    );
  });

  it("rejects a simulation with a registry id or a non-inferred certainty", () => {
    const bad = fc.oneof(
      fc.record({ ids: fc.constant(["probes"]), c: fc.constant("inferred") }),
      fc.record({
        ids: fc.constant(["simulation:probes"]),
        c: fc.constantFrom("measured", "official", "reference"),
      }),
    );
    fc.assert(
      fc.property(slot, bad, (s, { ids, c }) => {
        const b = kindBundle("simulation");
        b["familyCounts"]["0"].f[s] = fact(ids, c);
        expect(validateReplayBundle(b)).toEqual({ ok: false, path: `familyCounts.0.f.${s}` });
      }),
    );
  });

  it("never throws for any JSON value", () => {
    fc.assert(
      fc.property(fc.jsonValue(), fc.constantFrom("recorded", "simulation"), (v, kind) => {
        const b = kindBundle(kind);
        b["results"].ES["1"] = v;
        b["bins"] = [0, 1];
        expect(typeof validateReplayBundle(b).ok).toBe("boolean");
      }),
    );
  });
});
