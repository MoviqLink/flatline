import { describe, it } from "vitest";
import * as fc from "fast-check";
import { passthrough } from "./index.js";

describe("passthrough (property)", () => {
  it("returns the same value for any input", () => {
    // **Validates: Requirements 3.3**
    fc.assert(fc.property(fc.anything(), (x) => Object.is(passthrough(x), x)));
  });
});
