import { describe, expect, it } from "vitest";
import { zoneName } from "./zone-name.js";

describe("zoneName", () => {
  it("names a country code in English", () => {
    expect(zoneName("ES")).toBe("Spain");
    expect(zoneName("PT")).toBe("Portugal");
  });
  it("falls back to the code for a region code", () => {
    expect(zoneName("ES-CN")).toBe("ES-CN");
  });
  it("falls back to the code for a code the platform cannot name", () => {
    expect(zoneName("XZ")).toBe("XZ");
  });
});
