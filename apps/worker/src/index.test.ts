import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { makeHandler } from "./index.js";
import { fakeEnv, fakeOrigin, GENERATED_EPOCH, readingArb } from "./test-support.js";

describe("the handler", () => {
  it("hands every other path to the static assets (the single-page fallback)", async () => {
    const origin = fakeOrigin({});
    const res = await makeHandler(origin)(
      new Request("https://site.test/replay/iberia"),
      fakeEnv(),
    );
    expect(await res.text()).toBe("<!doctype html>app");
    expect(origin.asked).toEqual([]);
  });

  it("is called directly, with a fake origin, and never through wrangler", () => {
    expect(typeof makeHandler(fakeOrigin({}))).toBe("function");
  });
});

describe("read-only emergency queries", () => {
  const snapshot = fc.sample(readingArb, { seed: 130, numRuns: 1 })[0]!;
  const zone = Object.keys(snapshot.state.zones)[0]!;
  const request = (path: string, method = "GET", data?: unknown) =>
    new Request("https://site.test" + path, {
      method,
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    });
  const rpc = (method: string, params: unknown) => ({ jsonrpc: "2.0", id: 2, method, params });
  it("discovers the agent, queries one zone and returns the same stale snapshot as the API and MCP", async () => {
    const handle = makeHandler(fakeOrigin(snapshot.files), () => GENERATED_EPOCH + 9999);
    const env = fakeEnv();
    const card = await (await handle(request("/.well-known/agent-card.json"), env)).json();
    expect(card).toMatchObject({ protocolVersion: "0.3.0", url: "https://site.test/a2a" });
    const country = await (await handle(request(`/api/v1/status/${zone}.json`), env)).json();
    expect(country).toMatchObject({
      zone,
      stale: true,
      generatedAt: snapshot.state.reading.generatedAt,
    });
    const message = {
      kind: "message",
      role: "user",
      messageId: "q",
      contextId: "session",
      parts: [{ kind: "text", text: zone }],
    };
    const a = await (
      await handle(request("/a2a", "POST", rpc("message/send", { message })), env)
    ).json();
    expect(a.result).toMatchObject({ kind: "message", role: "agent", contextId: "session" });
    expect(a.result.parts[1].data).toEqual(country);
    const m = await (
      await handle(
        request("/mcp", "POST", rpc("tools/call", { name: "get_zone", arguments: { zone } })),
        env,
      )
    ).json();
    expect(m.result.structuredContent).toEqual(country);
  });
  it("keeps local UPS data scoped to one installation and marks an expired sample unknown", async () => {
    const handle = makeHandler(fakeOrigin({}), () => 2000);
    const env = {
      ...fakeEnv(),
      nodeStatus: async () => ({
        source: "nut",
        state: "battery",
        observedAt: 1000,
        serial: "private",
      }),
    };
    const data = await (await handle(request("/api/v1/node.json"), env)).json();
    expect(data).toMatchObject({
      scope: "one-installation",
      stale: true,
      state: "unknown",
      lastObservedState: "battery",
    });
    expect(data).not.toHaveProperty("serial");
    expect((await handle(request("/api/v1/node.json"), fakeEnv())).status).toBe(404);
    const msg = {
      kind: "message",
      role: "user",
      messageId: "id",
      parts: [{ kind: "file", file: { uri: "https://unused.test/" } }],
    };
    const invalid = await (
      await handle(request("/a2a", "POST", rpc("message/send", { message: msg })), env)
    ).json();
    expect(invalid.error.code).toBe(-32602);
  });
  it("uses the same compact coverage list and UPS journal across all three interfaces", async () => {
    const handle = makeHandler(fakeOrigin(snapshot.files), () => GENERATED_EPOCH + 9999);
    const env = {
      ...fakeEnv(),
      nodeEvents: async () => [
        { source: "nut", state: "utility", observedAt: 100, serial: "discard" },
        { source: "nut", state: "battery", observedAt: 110 },
        { source: "nut", state: "utility", observedAt: 120, reason: "voltage-regulation" },
      ],
    };
    for (const [path, q, tool] of [
      ["/api/v1/status.json", "zones", "list_zones"],
      ["/api/v1/node-events.json", "node-events", "get_node_events"],
    ] as const) {
      const http = await (await handle(request(path), env)).json();
      const message = {
        kind: "message",
        role: "user",
        messageId: "test",
        parts: [{ kind: "data", data: { query: q } }],
      };
      const a2a = await (
        await handle(request("/a2a", "POST", rpc("message/send", { message })), env)
      ).json();
      const mcp = await (
        await handle(request("/mcp", "POST", rpc("tools/call", { name: tool })), env)
      ).json();
      expect(a2a.result.parts[1].data).toEqual(http);
      expect(mcp.result.structuredContent).toEqual(http);
      expect(JSON.stringify(http)).not.toContain("discard");
    }
  });

  it("treats a malformed source as unavailable and rejects a conflicting UPS journal", async () => {
    const origin = fakeOrigin({ "/api/v1/state.json": JSON.stringify({ reading: null }) });
    const handle = makeHandler(origin, () => 2000);
    const regional = await handle(request("/api/v1/status/ES.json"), fakeEnv());
    expect(regional.status).toBe(503);
    expect(await regional.json()).toMatchObject({ generatedAt: null, stale: true });
    const journal = await handle(request("/api/v1/node-events.json"), {
      ...fakeEnv(),
      nodeEvents: async () => [
        { source: "nut", state: "utility", observedAt: 150 },
        { source: "nut", state: "battery", observedAt: 130 },
      ],
    });
    expect(journal.status).toBe(503);
    expect(await journal.json()).toMatchObject({ available: false, events: [] });
  });
});
