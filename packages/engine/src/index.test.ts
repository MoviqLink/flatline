import { describe, it, expect } from "vitest";
import { identity } from "./index.js";

describe("identity", () => {
  it("returns its argument unchanged", () => {
    expect(identity(42)).toBe(42);
  });
});
