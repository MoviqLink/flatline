import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { makeHandler } from "../index.js";
import { GENERATED_EPOCH, fakeEnv, fakeOrigin, readingArb } from "../test-support.js";
import type { Reading } from "../test-support.js";

const call = (name: string, args: unknown, id = 1): Request =>
  new Request("https://site.test/mcp", {
    method: "POST",
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });

async function structured(r: Reading, name: string, args: unknown, now = GENERATED_EPOCH + 60) {
  const res = await makeHandler(fakeOrigin(r.files), () => now)(call(name, args), fakeEnv());
  const body = (await res.json()) as {
    result: {
      structuredContent: Record<string, unknown>;
      content: { text: string }[];
      isError?: boolean;
    };
  };
  return body.result;
}

// Feature: live-reading, Property 13: the MCP endpoint rejects non-POST methods
// **Validates: Requirements 8.1**
describe("mcp: methods", () => {
  it("answers 405 to anything but POST", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom("GET", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"),
        async (method) => {
          const res = await makeHandler(fakeOrigin({}))(
            new Request("https://site.test/mcp", { method }),
            fakeEnv(),
          );
          expect(res.status).toBe(405);
          expect(res.headers.get("allow")).toBe("POST");
        },
      ),
      { numRuns: 30 },
    );
  });
});

// Feature: live-reading, Property 14: results always carry the reading time and the staleness
// **Validates: Requirements 8.4**
describe("mcp: reading time", () => {
  it("every tool's result has generatedAt and a stale flag that is true exactly past 45 minutes", async () => {
    await fc.assert(
      fc.asyncProperty(
        readingArb,
        fc.integer({ min: -600, max: 20_000 }),
        fc.integer({ min: 0, max: 4 }),
        async (r, age, k) => {
          const code = Object.keys(r.state.zones)[0] as string;
          const tool = [
            ["list_zones", {}],
            ["get_zone", { zone: code }],
            ["get_line", { zone: code }],
            ["list_blackouts", {}],
            ["get_scoreboard", {}],
          ][k] as [string, unknown];
          const res = await structured(r, tool[0], tool[1], GENERATED_EPOCH + age);
          // list_blackouts and get_scoreboard have no site file in this fake: an error that still carries the time.
          expect(res.structuredContent["generatedAt"]).toBe("2026-12-03T10:03:00Z");
          expect(res.structuredContent["stale"]).toBe(age > 2700);
          expect(JSON.parse(res.content[0]?.text ?? "{}")).toEqual(res.structuredContent);
        },
      ),
      { numRuns: 150 },
    );
  });

  it("says stale, with no time, when there is no reading", async () => {
    const res = await makeHandler(fakeOrigin({}))(call("list_zones", {}), fakeEnv());
    const body = (await res.json()) as {
      result: { structuredContent: Record<string, unknown>; isError: boolean };
    };
    expect(body.result.isError).toBe(true);
    expect(body.result.structuredContent).toMatchObject({ generatedAt: null, stale: true });
  });
});

// Feature: live-reading, Property 15: the zone tools return exactly the file content
// **Validates: Requirements 8.6**
describe("mcp: fidelity", () => {
  it("get_zone is the zone of api/v1/state.json and get_line is the line file", async () => {
    await fc.assert(
      fc.asyncProperty(
        readingArb,
        fc.nat(11),
        fc.constantFrom("long", "short"),
        async (r, i, size) => {
          const codes = Object.keys(r.state.zones);
          const code = codes[i % codes.length] as string;
          const z = await structured(r, "get_zone", { zone: code.toLowerCase() });
          expect(z.structuredContent["entry"]).toEqual(r.state.zones[code]);
          expect(z.structuredContent["grid"]).toEqual(r.state.grid[code]);
          const l = await structured(r, "get_line", { zone: code, size });
          const file = r.files[
            `/api/v1/line/${code}${size === "short" ? ".short" : ""}.txt`
          ] as string;
          expect(`${l.structuredContent["line"] as string}\n`).toBe(file);
          const all = await structured(r, "list_zones", {});
          expect(
            Object.keys(
              (all.structuredContent["zones"] as object[]).reduce<Record<string, unknown>>(
                (m, e) => ({ ...m, [(e as { zone: string }).zone]: 1 }),
                {},
              ),
            ),
          ).toEqual(codes);
        },
      ),
      { numRuns: 100 },
    );
  });
});
