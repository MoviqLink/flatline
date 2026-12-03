/** The short forms of list_zones and get_zone, and the full form that answers the file as it is. */
import { describe, expect, it } from "vitest";
import { makeHandler } from "../index.js";
import { fakeEnv, fakeOrigin } from "../test-support.js";
import { answer, bigState, size } from "./short-form-kit.js";
import type { Loose } from "../../../../packages/catalog-types/src/state-testkit.js";

describe("list_zones", () => {
  it("answers one short entry per zone, under 1,800 characters for 27 quiet zones", async () => {
    const out = await answer(bigState(), "list_zones", {});
    expect(out["zones"]).toHaveLength(27);
    expect(out["zones"][0]).toEqual({ zone: "AA", level: "none" });
    expect(out["summary"]).toBe(
      "27 zones: 27 none, 0 watch, 0 confirmed, 0 no reading. Reading of 2026-12-03T10:03:00Z, fresh.",
    );
    expect(out["stale"]).toBe(false);
    expect(size(out)).toBeLessThan(1800);
  });

  it("adds kind, since and line only to a zone whose level is not none", async () => {
    const state = bigState({ AA: "confirmed", BA: "watch" });
    const out = await answer(state, "list_zones", {});
    expect(out["summary"]).toContain("25 none, 1 watch, 1 confirmed");
    expect(out["zones"][0]).toEqual({
      zone: "AA",
      level: "confirmed",
      kind: "power",
      since: 1200,
      line: state["zones"]["AA"].line,
    });
    expect(out["zones"][2]).toEqual({ zone: "CA", level: "none" });
  });

  it("with full true answers what it answered before the short form", async () => {
    const state = bigState();
    const out = await answer(state, "list_zones", { full: true });
    expect(out["zones"]).toEqual(
      Object.entries(state["zones"] as Loose).map(([zone, z]) => ({
        zone,
        name: z["name"],
        level: z["level"],
        probability: z["probability"],
        kind: z["kind"],
      })),
    );
    expect(out["summary"]).toBeUndefined();
  });
});

describe("get_zone", () => {
  it("answers the short form under 900 characters", async () => {
    const state = bigState({ AA: "confirmed" });
    const out = await answer(state, "get_zone", { zone: "aa" });
    const z = state["zones"]["AA"];
    expect(out).toMatchObject({
      zone: "AA",
      name: "Zone AA",
      level: "confirmed",
      bin: 1200,
      probability: 0.01,
      kind: "power",
      darkShare: { value: 0.02, lower: null, upper: 0.05 },
      since: 1200,
      supportingBlocks: ["probes", "grid", "routes"],
      missingWitnesses: [],
      line: z.line,
    });
    expect(out["entry"]).toBeUndefined();
    expect(size(out)).toBeLessThan(900);
  });

  it("with full true answers the entry of the file and its grid entry", async () => {
    const state = bigState();
    const out = await answer(state, "get_zone", { zone: "AA", full: true });
    expect(out["entry"]).toEqual(state["zones"]["AA"]);
    expect(out["grid"]).toEqual(state["grid"]["AA"]);
  });

  it("says a missing zone exactly as before", async () => {
    const out = await answer(bigState(), "get_zone", { zone: "ZZ" });
    expect(out["error"]).toBe("Zone ZZ is not in the watch list.");
  });
});

describe("schemas", () => {
  it("both tools accept an optional boolean full", async () => {
    const handle = makeHandler(fakeOrigin({}), () => 0);
    const res = await handle(
      new Request("https://site.test/mcp", {
        method: "POST",
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
      fakeEnv(),
    );
    const tools = (
      (await res.json()) as {
        result: {
          tools: {
            name: string;
            inputSchema: { properties: Record<string, { type: string }>; required?: string[] };
          }[];
        };
      }
    ).result.tools;
    for (const name of ["list_zones", "get_zone"]) {
      const t = tools.find((x) => x.name === name);
      expect(t?.inputSchema.properties["full"]?.type).toBe("boolean");
      expect(t?.inputSchema.required ?? []).not.toContain("full");
    }
  });
});
