import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { UNAVAILABLE } from "./env.js";
import type { FetchImpl } from "./env.js";
import { makeHandler } from "./index.js";
import { ORIGIN, fakeEnv, fakeOrigin, throwingOrigin } from "./test-support.js";

const serverError: FetchImpl = () => Promise.resolve(new Response("no", { status: 500 }));

const paths = fc.oneof(
  fc.stringMatching(/^\/live\/[a-z0-9-]{1,12}\.json$/),
  fc.stringMatching(/^\/api\/v1\/[a-z0-9-]{1,12}\.json$/),
  fc.stringMatching(/^\/api\/v1\/line\/[A-Z]{2}\.(short\.)?txt$/),
  fc.stringMatching(/^\/lite\/[A-Z]{2}\.html$/),
  fc.constantFrom("/lite", "/lite/", "/lite/index.html"),
);
const get = (path: string): Request => new Request(`https://site.test${path}`);

// Feature: live-reading, Property 12: the proxy forwards matching paths and fails closed
// **Validates: Requirements 7.3, 7.4**
describe("worker proxy", () => {
  it("forwards the same path to LIVE_ORIGIN and returns its body with type, CORS and a 60 s cache", async () => {
    await fc.assert(
      fc.asyncProperty(paths, fc.string({ maxLength: 200 }), async (path, body) => {
        const target = path === "/lite" || path === "/lite/" ? "/lite/index.html" : path;
        const origin = fakeOrigin({ [target]: body });
        const res = await makeHandler(origin)(get(path), fakeEnv());
        expect(origin.asked).toEqual([`${ORIGIN}${target}`]);
        expect(res.status).toBe(200);
        expect(await res.text()).toBe(body);
        expect(res.headers.get("access-control-allow-origin")).toBe("*");
        expect(res.headers.get("cache-control")).toBe("public, max-age=60");
        const type = res.headers.get("content-type") ?? "";
        expect(type).toContain(
          target.endsWith(".json")
            ? "application/json"
            : target.endsWith(".txt")
              ? "text/plain"
              : "text/html",
        );
      }),
      { numRuns: 150 },
    );
  });

  it("answers 503 with one plain sentence when the origin fails or LIVE_ORIGIN is empty", async () => {
    const cases = [
      { origin: serverError, env: fakeEnv() },
      { origin: throwingOrigin, env: fakeEnv() },
      { origin: fakeOrigin({}), env: fakeEnv({}, "") },
      { origin: fakeOrigin({}), env: { ...fakeEnv(), LIVE_ORIGIN: undefined } },
    ];
    await fc.assert(
      fc.asyncProperty(paths, fc.constantFrom(...cases), async (path, c) => {
        const res = await makeHandler(c.origin)(get(path), c.env);
        expect(res.status).toBe(503);
        expect(await res.text()).toBe(UNAVAILABLE);
        expect(res.headers.get("content-type")).toContain("text/plain");
        expect(res.headers.get("access-control-allow-origin")).toBe("*");
      }),
      { numRuns: 100 },
    );
  });

  it("only reads: any other method is refused, and no path leaves the origin", async () => {
    const origin = fakeOrigin({});
    const h = makeHandler(origin);
    const res = await h(
      new Request("https://site.test/api/v1/state.json", { method: "POST", body: "x" }),
      fakeEnv(),
    );
    expect(res.status).toBe(405);
    // The URL parser removes dot segments before the Worker sees the path.
    await h(get("/api/../../etc/passwd"), fakeEnv());
    await h(get("/api/a%2F..%2Fb"), fakeEnv());
    expect(origin.asked.every((u) => !u.includes(".."))).toBe(true);
  });
});
