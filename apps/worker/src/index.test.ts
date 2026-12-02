import { describe, it, expect } from "vitest";
import { stub } from "./index.js";

describe("stub", () => {
  it("returns the package name", () => {
    expect(stub()).toBe("worker");
  });
});
