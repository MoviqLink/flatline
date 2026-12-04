import { describe, expect, it } from "vitest";
import type { FetchImpl } from "./env.js";
import { makeHandler } from "./index.js";
import { fakeEnv, fakeOrigin } from "./test-support.js";

const get = (path: string): Request => new Request("https://site.test" + path);

describe("the public contact link", () => {
  it("redirects to the repository issue tracker without making an upstream request", async () => {
    const response = await makeHandler(async () => {
      throw new Error("The contact redirect must not fetch upstream");
    })(get("/api/contact/issue-tracker"), fakeEnv());
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://github.com/MoviqLink/flatline/issues");
  });
});

describe("/lite without the final slash", () => {
  const counting = (): { fetchImpl: FetchImpl; calls: () => number } => {
    let n = 0;
    return {
      fetchImpl: () => {
        n += 1;
        return Promise.resolve(new Response("x"));
      },
      calls: () => n,
    };
  };

  it.each(["GET", "HEAD"])(
    "redirects %s to /lite/ with the query, CORS and no origin call",
    async (method) => {
      for (const [path, location] of [
        ["/lite", "/lite/"],
        ["/lite?a=1&b=2", "/lite/?a=1&b=2"],
        ["/lite/es", "/lite/es/"],
        ["/lite/es?a=1", "/lite/es/?a=1"],
      ] as const) {
        const o = counting();
        const res = await makeHandler(o.fetchImpl)(
          new Request("https://site.test" + path, { method }),
          fakeEnv(),
        );
        expect(res.status).toBe(308);
        expect(res.headers.get("location")).toBe(location);
        expect(res.headers.get("access-control-allow-origin")).toBe("*");
        expect(await res.text()).toBe("");
        expect(o.calls()).toBe(0);
      }
    },
  );

  it("serves the Spanish index and country addresses", async () => {
    const origin = fakeOrigin({
      "/lite/es/index.html": "<p>Lectura</p>",
      "/lite/es/ES.html": "<p>España</p>",
    });
    const handle = makeHandler(origin);
    const index = await handle(get("/lite/es/"), fakeEnv());
    const country = await handle(get("/lite/es/ES"), fakeEnv());
    expect(await index.text()).toContain("Lectura");
    expect(await country.text()).toContain("España");
  });

  it("answers /lite/ from the origin and refuses other methods with 405", async () => {
    const origin = fakeOrigin({ "/lite/index.html": "<p>index</p>" });
    const ok = await makeHandler(origin)(get("/lite/"), fakeEnv());
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("<p>index</p>");
    const o = counting();
    const post = await makeHandler(o.fetchImpl)(
      new Request("https://site.test/lite", { method: "POST", body: "x" }),
      fakeEnv(),
    );
    expect(post.status).toBe(405);
    expect(o.calls()).toBe(0);
  });
});
