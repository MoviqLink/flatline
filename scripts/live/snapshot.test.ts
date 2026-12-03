import { describe, expect, it, vi } from "vitest";
import { validateStateFile } from "@flatline/catalog-types";
import type { StateFile } from "@flatline/catalog-types";
import { runSnapshot } from "./snapshot.ts";
import { filesOf, liveInput, snapshotArgs } from "./run-testkit.ts";
import { findRestricted, restrictedValues } from "./no-raw.ts";

const ZONES = ["DE", "ES", "PT"];

// Test only: `inject` writes the first IODA value of the input into a note of the state file,
// which is what a leak would look like. No production switch does this.
const sw = vi.hoisted(() => ({ inject: false }));
vi.mock("./to-state.ts", async (actual) => {
  const m = await actual<typeof import("./to-state.ts")>();
  const toState: typeof m.toState = (a) => {
    const s = m.toState(a);
    const raw = a.input.zones
      .flatMap((z) => z.observations.flat())
      .find((o) => o.kind === "level" && o.family.startsWith("ioda-"));
    const [code, z] = Object.entries(s.zones)[0] ?? [];
    if (!sw.inject || raw?.kind !== "level" || code === undefined || z === undefined) return s;
    return { ...s, zones: { ...s.zones, [code]: { ...z, note: `level ${String(raw.value)}` } } };
  };
  return { ...m, toState };
});

describe("snapshot from recorded-looking payloads", () => {
  it("writes the reading", async () => {
    const t = Date.now();
    const r = await runSnapshot(
      snapshotArgs({ zones: ZONES, dark: { ES: { share: 0.8, fromBin: 80 } } }),
    );
    if (!r.ok) throw new Error(r.error);
    console.log(r.value.log.join("\n"), Date.now() - t, "ms");
    for (const [p, t] of r.value.files) console.log(p, t.length);
    const s = JSON.parse(r.value.files.get("api/v1/state.json") as string);
    expect(validateStateFile(s).ok).toBe(true);
    console.log(JSON.stringify(s.zones.ES, null, 1).slice(0, 1800));
    console.log(JSON.stringify(s.devices).slice(0, 600), JSON.stringify(s.sources).slice(0, 1500));
  });
});

describe("the restricted-value check of a reading", () => {
  // 66 bins of 5 minutes, so that [t - 5 h, t - 30 min) holds a full grid baseline in PT.
  const run = Array.from({ length: 66 }, (_, i) => 5000 + i);
  const grid = run.map((_, i) => 30000 + 20 * i + (i % 2) * 7);

  it("builds when an IODA value of ES equals the baseline median of the grid demand of PT", () => {
    const probe = filesOf(liveInput(run, grid));
    if (!probe.ok) throw new Error(probe.error);
    const state = JSON.parse(probe.value.files.get("api/v1/state.json") as string) as StateFile;
    const pt = state.grid["PT"];
    const median = pt !== undefined && "reference" in pt ? pt.reference?.value : undefined;
    if (median === undefined) throw new Error("no grid reference in PT");
    expect(grid).not.toContain(median);
    const input = liveInput(
      run.map((v, i) => (i === 3 ? median : v)),
      grid,
    );
    const r = filesOf(input);
    if (!r.ok) throw new Error(r.error);
    expect(findRestricted(r.value.files, restrictedValues(input))).toBe("api/v1/state.json");
  });

  it("still stops a raw IODA value that reaches the state file", () => {
    sw.inject = true;
    try {
      const error = "a raw value of a witness that may not be stored is in api/v1/state.json";
      expect(filesOf(liveInput(run))).toEqual({ ok: false, error });
    } finally {
      sw.inject = false;
    }
  });
});
