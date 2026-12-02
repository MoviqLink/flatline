// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import type { ZoneResult } from "@flatline/catalog-types";
import { afterEach, describe, expect, it } from "vitest";
import { findForbiddenWords } from "../copy/word-rule.js";
import { esResult, frResult, ptResult } from "../test-support/test-bundle-zones.js";
import { AttributionSection } from "./AttributionSection.js";

afterEach(cleanup);
const show = (r: ZoneResult): HTMLElement | null => {
  const { container } = render(
    <AttributionSection result={r} timeZone="Europe/Madrid" mode="development" />,
  );
  return container.querySelector('[data-panel="attribution"]');
};

describe("AttributionSection", () => {
  it("shows nothing at level none", () => {
    expect(show(frResult(0))).toBeNull();
  });

  it("says Not decided yet when decidedAt is null, at watch", () => {
    const el = show(ptResult(9));
    expect(el?.querySelector('[data-attr="decision"]')?.textContent).toBe("Not decided yet");
  });

  it("shows the decision time in UTC with local time once decided", () => {
    const el = show(esResult(9));
    expect(el?.querySelector('[data-attr="decision"]')?.textContent).toMatch(
      /^Decided at \d\d:\d\d UTC \(\d\d:\d\d Europe\/Madrid\)$/,
    );
  });

  it("shows the statistic with both thresholds as inferred figures", () => {
    const text = show(esResult(9))?.querySelector('[data-attr="statistic"]')?.textContent ?? "";
    expect(text).toContain("statistic");
    expect(text).toContain("-2.2 lower threshold");
    expect(text).toContain("2.2 upper threshold");
    expect(text.match(/inferred/g)).toHaveLength(3);
  });

  it("says uncalibrated, and drops it when calibrated", () => {
    const r = esResult(9);
    expect(show(r)?.querySelector('[data-attr="calibration"]')?.textContent).toBe("uncalibrated");
    cleanup();
    const cal = {
      ...r,
      attribution: { ...r.attribution, attributionCalibration: "calibrated" },
    } as ZoneResult;
    expect(show(cal)?.querySelector('[data-attr="calibration"]')).toBeNull();
  });

  it("renders the electrical kind label verbatim with its marker, and the grid and routes lines", () => {
    const el = show(esResult(9));
    expect(el?.querySelector('[data-verbatim="kind-label"]')?.textContent).toBe("Power outage");
    expect(el?.querySelector('[data-attr="grid"]')?.textContent).toBe("Grid evidence: grid");
    expect(el?.querySelector('[data-attr="routes"]')?.textContent).toBe("Routes: intact");
    expect(findForbiddenWords(el as Element)).toEqual([]);
  });

  it("renders an undetermined kind label as the engine gave it", () => {
    const el = show(ptResult(9));
    expect(el?.querySelector('[data-verbatim="kind-label"]')?.textContent).toBe(
      "Disruption, cause undetermined",
    );
    expect(el?.querySelector('[data-attr="grid"]')?.textContent).toBe("Grid evidence: none used");
  });
});
