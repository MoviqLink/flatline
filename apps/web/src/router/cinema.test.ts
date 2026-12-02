import { describe, expect, it } from "vitest";
import { isCinema } from "./cinema.js";

describe("isCinema", () => {
  it("is true only for cinema=1", () => {
    expect(isCinema("?cinema=1")).toBe(true);
    expect(isCinema("?a=b&cinema=1")).toBe(true);
  });
  it("ignores every other parameter and value", () => {
    for (const s of ["", "?cinema=0", "?cinema=", "?cinema=true", "?assemble=1", "?cinema=11"]) {
      expect(isCinema(s)).toBe(false);
    }
  });
});
