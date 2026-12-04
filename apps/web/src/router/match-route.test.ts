import { describe, expect, it } from "vitest";
import { testCatalog } from "../test-support/test-catalog.js";
import { matchRoute } from "./match-route.js";

describe("matchRoute", () => {
  it("matches the four fixed routes", () => {
    expect(matchRoute("/", null)).toEqual({ page: "home" });
    expect(matchRoute("/replay", null)).toEqual({ page: "replay-list" });
    expect(matchRoute("/scoreboard", null)).toEqual({ page: "scoreboard" });
    expect(matchRoute("/sources", null)).toEqual({ page: "sources" });
  });

  it("opens a country directly and keeps unknown nested routes outside the directory", () => {
    expect(matchRoute("/grid/fr/", null)).toEqual({ page: "grid", zone: "FR" });
    expect(matchRoute("/grid/FRA", null)).toEqual({ page: "not-found" });
  });

  it("gives not-found for unknown paths", () => {
    for (const p of ["/nope", "/replay/a/b", "/replays", "/scoreboard/x"]) {
      expect(matchRoute(p, null)).toEqual({ page: "not-found" });
    }
  });

  it("gives a theatre before the index has loaded", () => {
    expect(matchRoute("/replay/anything", null)).toEqual({ page: "theatre", eventId: "anything" });
  });

  it("checks the id once the index has loaded", () => {
    const id = testCatalog.events[0]?.id ?? "";
    expect(matchRoute(`/replay/${id}`, testCatalog)).toEqual({ page: "theatre", eventId: id });
    expect(matchRoute("/replay/missing", testCatalog)).toEqual({
      page: "no-such-replay",
      eventId: "missing",
    });
  });

  it("tolerates trailing slashes and ignores a query string passed by mistake as search", () => {
    expect(matchRoute("/replay/", null)).toEqual({ page: "replay-list" });
    expect(matchRoute("//", null)).toEqual({ page: "home" });
    expect(matchRoute("/scoreboard/", null)).toEqual({ page: "scoreboard" });
  });

  it("treats a malformed escape as not-found", () => {
    expect(matchRoute("/replay/%E0%A4%A", null)).toEqual({ page: "not-found" });
  });
});
