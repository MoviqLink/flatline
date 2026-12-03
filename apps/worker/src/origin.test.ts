import { describe, expect, it } from "vitest";
import { ORIGIN_TIMEOUT_MS, UNAVAILABLE } from "./env.js";
import type { FetchImpl } from "./env.js";
import { makeHandler } from "./index.js";
import { fakeEnv, fakeOrigin } from "./test-support.js";

const status =
  (code: number): FetchImpl =>
  () =>
    Promise.resolve(new Response("x", { status: code }));
const get = (path: string): Request => new Request("https://site.test" + path);

describe("the answers of the origin", () => {
  it("passes a 404 on and turns any other failure into 503", async () => {
    const missing = await makeHandler(status(404))(get("/api/v1/line/XX.txt"), fakeEnv());
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe("There is no such file in the live reading.");
    expect(missing.headers.get("access-control-allow-origin")).toBe("*");
    const bad = await makeHandler(status(502))(get("/api/v1/state.json"), fakeEnv());
    expect(bad.status).toBe(503);
    expect(await bad.text()).toBe(UNAVAILABLE);
  });

  it("waits at most ORIGIN_TIMEOUT_MS: the request carries a signal and an abort is 503", async () => {
    expect(ORIGIN_TIMEOUT_MS).toBe(8000);
    const signals: (AbortSignal | null | undefined)[] = [];
    const aborting: FetchImpl = (_input, init) => {
      signals.push(init?.signal);
      return Promise.reject(new DOMException("timed out", "TimeoutError"));
    };
    const res = await makeHandler(aborting)(get("/live/state.json"), fakeEnv());
    expect(res.status).toBe(503);
    expect(await res.text()).toBe(UNAVAILABLE);
    expect(signals[0]).toBeInstanceOf(AbortSignal);
  });

  it("gives every origin request a signal", async () => {
    const seen: (AbortSignal | null | undefined)[] = [];
    const origin = fakeOrigin({ "/lite/ES.html": "<p>ok</p>" });
    const spy: FetchImpl = (input, init) => {
      seen.push(init?.signal);
      return origin(input, init);
    };
    const res = await makeHandler(spy)(get("/lite/ES"), fakeEnv());
    expect(res.status).toBe(200);
    expect(seen[0]).toBeInstanceOf(AbortSignal);
  });
});

describe("the CORS preflight", () => {
  it.each(["/mcp", "/api/v1/state.json", "/lite", "/live/state.json"])(
    "answers 204 on %s",
    async (path) => {
      const res = await makeHandler(fakeOrigin({}))(
        new Request("https://site.test" + path, {
          method: "OPTIONS",
          headers: { "access-control-request-method": "POST", origin: "https://other.test" },
        }),
        fakeEnv(),
      );
      expect(res.status).toBe(204);
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
      expect(res.headers.get("access-control-allow-methods")).toBe("GET, HEAD, POST, OPTIONS");
      expect(res.headers.get("access-control-allow-headers")).toBe(
        "content-type, accept, mcp-protocol-version",
      );
      expect(res.headers.get("access-control-max-age")).toBe("86400");
    },
  );

  it("leaves GET on /mcp at 405", async () => {
    const res = await makeHandler(fakeOrigin({}))(get("/mcp"), fakeEnv());
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
  });
});
