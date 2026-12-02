import { describe, it } from "vitest";
import * as fc from "fast-check";
import { identity } from "./index.js";

describe("identity (property)", () => {
  it("returns the same value for any input", () => {
    // **Validates: Requirements 2.3**
    fc.assert(fc.property(fc.anything(), (x) => Object.is(identity(x), x)));
  });
});
