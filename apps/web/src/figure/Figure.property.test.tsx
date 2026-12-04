// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Figure, FIGURE_WITHHELD, type FigureProps } from "./Figure.js";

const CERTAINTIES = ["official", "measured", "inferred", "reference"] as const;
const UNITS = ["probability", "share", "count"] as const;

const validSource = fc.array(fc.constantFrom("ripe-atlas", "ioda", "unknown-source"), {
  minLength: 1,
  maxLength: 3,
});
const badSource = fc.oneof(
  fc.constant(undefined),
  fc.constant([] as string[]),
  fc.constant("ripe-atlas"),
  fc.array(fc.constantFrom("", "  "), { minLength: 1, maxLength: 2 }),
  fc.tuple(fc.constant("ripe-atlas"), fc.constantFrom("", " ")).map(([a, b]) => [a, b]),
);
const validCertainty = fc.constantFrom(...CERTAINTIES);
const badCertainty = fc.oneof(
  fc.constant(undefined),
  fc.constant(""),
  fc.string().filter((s) => !(CERTAINTIES as readonly string[]).includes(s)),
);

const common = fc.record({
  value: fc.integer({ min: 0, max: 99999 }),
  unit: fc.constantFrom(...UNITS),
  observedAt: fc.integer({ min: 1_600_000_000, max: 1_900_000_000 }),
  retrievedAt: fc.integer({ min: 1_600_000_000, max: 1_900_000_000 }),
});

/** At least one of the two required fields is invalid. */
const invalidFigure = fc
  .tuple(
    common,
    fc.oneof(validSource, badSource),
    fc.oneof(validCertainty, badCertainty),
    fc.constantFrom<"source" | "certainty" | "both">("source", "certainty", "both"),
    validSource,
    validCertainty,
  )
  .map(([c, s, k, which, goodS, goodK]) => ({
    ...c,
    sourceId: which === "certainty" ? goodS : s,
    certainty: which === "source" ? goodK : k,
  }))
  .filter((f) => {
    const sOk =
      Array.isArray(f.sourceId) &&
      f.sourceId.length > 0 &&
      f.sourceId.every((x) => typeof x === "string" && x.trim() !== "");
    const kOk = (CERTAINTIES as readonly string[]).includes(f.certainty as string);
    return !(sOk && kOk);
  });

const validFigure = fc.tuple(common, validSource, validCertainty).map(([c, s, k]) => ({
  ...c,
  sourceId: s,
  certainty: k,
}));

const asProps = (f: object, mode: FigureProps["mode"]): FigureProps =>
  ({ ...f, mode }) as unknown as FigureProps;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Figure required fields", () => {
  /**
   * **Property 2: Figure component enforces its required fields per injected mode**
   * **Validates: Requirements 1.5, 1.6, 1.7, 24.5**
   */
  it("throws in development for any figure without a valid source or certainty", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    fc.assert(
      fc.property(invalidFigure, (f) => {
        expect(() => render(<Figure {...asProps(f, "development")} />)).toThrow(
          /Figure is missing required field: (sourceId|certainty)/,
        );
        cleanup();
      }),
      { numRuns: 100 },
    );
  });

  it("renders value, unit, observation time and certainty for any valid figure in development", () => {
    fc.assert(
      fc.property(validFigure, (f) => {
        const { container } = render(<Figure {...asProps(f, "development")} />);
        expect(container.querySelector(".figure-value")?.textContent).toMatch(/\d/);
        expect(container.querySelector(".figure-unit")?.textContent).toBe(f.unit);
        expect(container.querySelector(".figure-time")?.getAttribute("datetime")).toBe(
          new Date(f.observedAt * 1000).toISOString(),
        );
        expect(container.querySelector(".figure-source")).toBeNull();
        expect(container.querySelector(".figure-certainty")?.textContent).toBe(f.certainty);
        cleanup();
      }),
      { numRuns: 100 },
    );
  });

  it("never renders a bare number for an invalid figure in production", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    fc.assert(
      fc.property(invalidFigure, (f) => {
        log.mockClear();
        const { container } = render(<Figure {...asProps(f, "production")} />);
        const text = container.textContent ?? "";
        expect(text).toContain(FIGURE_WITHHELD);
        expect(text).not.toMatch(/\d/);
        expect(log).toHaveBeenCalledTimes(1);
        cleanup();
      }),
      { numRuns: 100 },
    );
  });
});
