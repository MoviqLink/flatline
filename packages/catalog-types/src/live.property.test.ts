import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { liveBundle, stateFile } from "./state-testkit.js";
import type { Loose } from "./state-testkit.js";
import { validateReplayBundle } from "./validate.js";
import { validateStateFile } from "./validate-state.js";

const RUNS = { numRuns: 100 };

// Each mutation flips one live mark of a valid live bundle.
const FLIPS: readonly ((b: Loose) => void)[] = [
  (b) => (b["kind"] = "recorded"),
  (b) => (b["kind"] = "simulation"),
  (b) => delete b["generatedAt"],
  (b) => (b["generatedAt"] = "not a time"),
  (b) => (b["name"] = "Iberian Peninsula, 28 April 2025"),
  (b) => (b["verifiedAccount"].verdict = "match"),
  (b) => (b["verifiedAccount"].quote = "a quote"),
  (b) => (b["verifiedAccount"].verifiedOnsetUtc = "2025-04-28T10:33:00Z"),
];

describe("Feature: live-reading, Property 3: live marks match the live kind exactly", () => {
  it("a live bundle passes", () => {
    expect(validateReplayBundle(liveBundle()).ok).toBe(true);
  });

  it("flipping any live mark makes it fail", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: FLIPS.length - 1 }), (i) => {
        const b = liveBundle();
        (FLIPS[i] as (b: Loose) => void)(b);
        expect(validateReplayBundle(b).ok).toBe(false);
      }),
      RUNS,
    );
  });

  it("a recorded bundle with a live mark fails, and without one passes", () => {
    fc.assert(
      fc.property(fc.boolean(), fc.boolean(), (withTime, withName) => {
        const b = liveBundle();
        b["kind"] = "recorded";
        b["verifiedAccount"] = { ...b["verifiedAccount"], verdict: "no-precise-source" };
        if (!withTime) delete b["generatedAt"];
        if (!withName) b["name"] = "Iberian Peninsula, 28 April 2025";
        expect(validateReplayBundle(b).ok).toBe(!withTime && !withName);
      }),
      RUNS,
    );
  });
});

const PATHS = ["reading", "zones", "grid", "devices", "sources"] as const;

describe("Feature: live-reading, Property 16: the state validator matches the shape", () => {
  it("accepts a valid file", () => {
    expect(validateStateFile(stateFile()).ok).toBe(true);
  });

  it("rejects a file without a part, naming it", () => {
    fc.assert(
      fc.property(fc.constantFrom(...PATHS), (part) => {
        const s = stateFile();
        delete s[part];
        const r = validateStateFile(s);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.path.startsWith(part)).toBe(true);
      }),
      RUNS,
    );
  });

  it("rejects a mistyped field, naming it", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (junk) => {
        const s = stateFile();
        s["zones"]["ES"].name = junk;
        const r = validateStateFile(s);
        const good = typeof junk === "string" && junk.length > 0;
        expect(r.ok).toBe(good);
        if (!r.ok) expect(r.path).toBe("zones.ES.name");
      }),
      RUNS,
    );
  });

  it("never throws on any JSON", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (v) => typeof validateStateFile(v).ok === "boolean"),
      RUNS,
    );
  });
});
