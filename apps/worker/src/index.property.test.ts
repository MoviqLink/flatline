import { describe, it } from "vitest";
import * as fc from "fast-check";
import { stub } from "./index.js";

describe("stub (property)", () => {
  it('always returns "worker"', () => {
    // **Validates: Requirements 5.3**
    fc.assert(fc.property(fc.constant(undefined), () => stub() === "worker"));
  });
});
