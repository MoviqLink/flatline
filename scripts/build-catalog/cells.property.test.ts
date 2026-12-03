// Property 6: Cells are at least 100 km and never a device. **Validates: Requirements 3.2**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { cellOf, stepOf } from "./cells.ts";

const lat = fc.double({ min: -89.999, max: 89.999, noNaN: true });
const lon = fc.double({ min: -180, max: 179.999, noNaN: true });

describe("cells (Property 6)", () => {
  it("is at least 100 km wide and tall at every latitude", () => {
    fc.assert(
      fc.property(lat, (a) => {
        const y = Math.floor(a);
        const edge = Math.max(Math.abs(y), Math.abs(y + 1));
        const width = stepOf(y) * 111.32 * Math.cos((edge * Math.PI) / 180);
        expect(width >= 100 || stepOf(y) === 360).toBe(true);
      }),
    );
  });

  it("places the centre from the cell alone: two devices of one cell share it", () => {
    fc.assert(
      fc.property(lat, lon, fc.double({ min: 0, max: 0.999, noNaN: true }), (a, b, f) => {
        const c = cellOf(a, b);
        const y = Math.floor(a);
        const other = cellOf(y + f, b);
        expect(other).toEqual(c);
        expect(c.lat).toBe(y + 0.5);
        expect(Math.abs(c.lat - a)).toBeLessThanOrEqual(0.5);
      }),
    );
  });
});
