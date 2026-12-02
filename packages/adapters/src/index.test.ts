import { describe, it, expect } from "vitest";
import { passthrough } from "./index.js";

describe("passthrough", () => {
  it("returns its argument unchanged", () => {
    expect(passthrough("hello")).toBe("hello");
  });
});
