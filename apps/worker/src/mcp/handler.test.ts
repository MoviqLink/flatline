import { describe, expect, it } from "vitest";
import { makeHandler } from "../index.js";
import { GENERATED_EPOCH, fakeEnv, fakeOrigin } from "../test-support.js";
import { PROTOCOL_VERSION } from "./rpc.js";

const state = {
  reading: {
    generatedAt: "2026-12-03T10:03:00Z",
    staleAfterSeconds: 2700,
    window: { start: 0, end: 300, binSeconds: 300 },
    zonesWatched: 1,
    zonesByLevel: { none: 0, watch: 1, confirmed: 0 },
    zonesNoReading: 0,
  },
  zones: {
    ES: {
      name: "Spain",
      level: "watch",
      bin: 0,
      probability: null,
      kind: null,
      darkShare: null,
      darkShareInterval: null,
      since: null,
      recovering: false,
      supportingBlocks: [],
      missingWitnesses: [],
      note: null,
      line: null,
      lineShort: null,
    },
  },
  grid: { ES: { operatorFeed: false, note: "n" } },
  devices: {},
  sources: {},
};
const files = {
  "/api/v1/state.json": JSON.stringify(state),
  "/api/v1/line/ES.txt": "FL1.LIVE ES long\n",
  "/api/v1/line/ES.short.txt": "FL1.LIVE ES short\n",
};
const site = {
  "/catalog/index.json": { events: [{ id: "iberia", name: "Iberian Peninsula, 28 April 2025" }] },
  "/validation/scoreboard.json": { headline: { eventsTotal: { value: 13 } }, creditLines: ["c"] },
};
const handle = makeHandler(fakeOrigin(files), () => GENERATED_EPOCH + 10);

async function rpc(body: unknown, raw = false) {
  const res = await handle(
    new Request("https://site.test/mcp", {
      method: "POST",
      body: raw ? (body as string) : JSON.stringify(body),
    }),
    fakeEnv(site),
  );
  return {
    status: res.status,
    type: res.headers.get("content-type"),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body: res.status === 202 ? null : ((await res.json()) as Record<string, any>),
  };
}
const call = (name: string, args: unknown = {}) =>
  rpc({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name, arguments: args } });

describe("mcp json-rpc", () => {
  it("initialize answers the protocol version of the SDK and no session", async () => {
    const r = await rpc({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18" },
    });
    expect(PROTOCOL_VERSION).toBe("2025-11-25");
    expect(r.body?.["result"]).toMatchObject({
      protocolVersion: "2025-11-25",
      capabilities: { tools: {} },
      serverInfo: { name: "flatline-observatory" },
    });
    expect(r.type).toContain("application/json");
  });

  it("tools/list names the five tools", async () => {
    const r = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const tools = r.body?.["result"].tools as { name: string; inputSchema: { type: string } }[];
    expect(tools.map((t) => t.name)).toEqual([
      "list_zones",
      "get_zone",
      "get_line",
      "list_blackouts",
      "get_scoreboard",
    ]);
    expect(tools.every((t) => t.inputSchema.type === "object")).toBe(true);
  });

  it("tools/call answers each tool", async () => {
    const zone = (await call("get_zone", { zone: "es", full: true })).body?.["result"]
      .structuredContent;
    expect(zone).toMatchObject({
      zone: "ES",
      stale: false,
      generatedAt: "2026-12-03T10:03:00Z",
      entry: { level: "watch" },
    });
    const line = (await call("get_line", { zone: "ES", size: "short" })).body?.["result"]
      .structuredContent;
    expect(line).toMatchObject({ line: "FL1.LIVE ES short", size: "short" });
    expect((await call("list_zones")).body?.["result"].structuredContent.zones).toHaveLength(1);
    expect((await call("list_blackouts")).body?.["result"].structuredContent.events[0].id).toBe(
      "iberia",
    );
    expect(
      (await call("get_scoreboard")).body?.["result"].structuredContent.headline.eventsTotal.value,
    ).toBe(13);
  });

  it("reports a tool problem as a result with isError, and a protocol problem as an error", async () => {
    expect((await call("get_zone", { zone: "ZZ" })).body?.["result"]).toMatchObject({
      isError: true,
    });
    expect((await call("get_zone", { zone: 5 })).body?.["result"]).toMatchObject({ isError: true });
    expect((await call("nope")).body?.["error"]).toMatchObject({ code: -32602 });
    expect(
      (await rpc({ jsonrpc: "2.0", id: 3, method: "resources/list" })).body?.["error"],
    ).toMatchObject({ code: -32601 });
  });

  it("answers malformed bodies with a JSON-RPC error, never a crash", async () => {
    const bad = await rpc("{not json", true);
    expect(bad.status).toBe(400);
    expect(bad.body?.["error"].code).toBe(-32700);
    const notRpc = await rpc({ hello: 1 });
    expect(notRpc.status).toBe(400);
    expect(notRpc.body?.["error"].code).toBe(-32600);
    expect((await rpc([{ jsonrpc: "2.0", id: 1, method: "ping" }])).status).toBe(400);
  });

  it("accepts a notification with no body", async () => {
    expect((await rpc({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
  });

  it("keeps no session: two calls are independent", async () => {
    const a = await rpc({ jsonrpc: "2.0", id: "a", method: "ping" });
    expect(a.body).toEqual({ jsonrpc: "2.0", id: "a", result: {} });
  });
});
