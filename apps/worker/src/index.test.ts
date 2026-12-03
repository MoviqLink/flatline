import { describe, expect, it } from "vitest";
import { makeHandler } from "./index.js";
import { fakeEnv, fakeOrigin } from "./test-support.js";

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
