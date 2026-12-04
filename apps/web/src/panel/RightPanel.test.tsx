// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReplayBundle, ZoneResult } from "@flatline/catalog-types";
import { afterEach, describe, expect, it } from "vitest";
import { findForbiddenWords } from "../copy/word-rule.js";
import { BundleProvider, useBundle } from "../data/BundleContext.js";
import { FigureModeProvider } from "../shell/figure-mode.js";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { RightPanel } from "./RightPanel.js";

const BINS = iberiaTestBundle.bins;
afterEach(cleanup);
let ctx: ReturnType<typeof useBundle>;
function Probe(): null {
  ctx = useBundle();
  return null;
}
function mount(
  zone: string | null,
  binIndex: number,
  bundle: ReplayBundle = iberiaTestBundle,
): void {
  render(
    <FigureModeProvider mode="development">
      <BundleProvider bundle={bundle}>
        <Probe />
        <RightPanel shapeCodes={new Set(["ES", "PT", "FR"])} />
      </BundleProvider>
    </FigureModeProvider>,
  );
  act(() => {
    ctx.setSelectedBin(BINS[binIndex] as number);
    ctx.setSelectedZone(zone);
  });
}
const panel = (): HTMLElement => document.querySelector('[data-panel="root"]') as HTMLElement;
const text = (): string => panel().textContent ?? "";

function patched(zone: string, i: number, patch: Partial<ZoneResult>): ReplayBundle {
  const at = String(BINS[i]);
  const old = iberiaTestBundle.results[zone]?.[at] as ZoneResult;
  return {
    ...iberiaTestBundle,
    results: {
      ...iberiaTestBundle.results,
      [zone]: { ...iberiaTestBundle.results[zone], [at]: { ...old, ...patch } },
    },
  };
}

describe("RightPanel", () => {
  it("is closed with no selected zone", () => {
    mount(null, 9);
    expect(document.querySelector('[data-panel="root"]')).toBeNull();
  });

  it("shows headline, fused trace, witness charts, then the task 19 slots, in order", () => {
    mount("ES", 9);
    const kids = Array.from(panel().children).map(
      (e) => e.getAttribute("data-panel") ?? e.getAttribute("data-slot") ?? e.className,
    );
    const at = (s: string): number => kids.findIndex((k) => k.includes(s));
    expect(at("headline")).toBe(0);
    expect(at("fused-trace")).toBeGreaterThan(at("headline"));
    expect(at("witness-chart")).toBeGreaterThan(at("fused-trace"));
    expect(at("witness-status")).toBeGreaterThan(at("witness-chart"));
    expect(at("verified-account")).toBe(kids.length - 1);
    expect(at("credit-lines")).toBe(-1);
  });

  it("states a confirmed electrical zone with the kind label verbatim, probability alone and one interval", () => {
    mount("ES", 9);
    expect(screen.getByText("Spain")).toBeInTheDocument();
    expect(document.querySelector('[data-panel="sentence"]')?.textContent).toMatch(
      /^Power outage\. Confirmed\. Estimated chance of disruption 98 %\. Devices estimated silent 89 % \(\d+ % to \d+ %\)\. 3 .*independent blocks/,
    );
    const sentence = document.querySelector('[data-panel="sentence"]') as Element;
    expect(sentence.querySelectorAll(".figure-certainty")).toHaveLength(1);
    expect(sentence.querySelectorAll(".figure-time")).toHaveLength(1);
    expect(sentence.querySelector(".figure-source")).toBeNull();
    expect(document.querySelector('[data-verbatim="kind-label"]')?.textContent).toBe(
      "Power outage",
    );
    expect(findForbiddenWords(panel())).toEqual([]);
    expect(document.querySelector('[data-panel="probability"]')?.textContent).not.toMatch(/ to /);
    expect(text()).not.toMatch(/customers/i);
  });

  it("states a watch zone with the engine's own kind label and a quiet zone with no kind", () => {
    mount("PT", 9);
    expect(document.querySelector('[data-panel="sentence"]')?.textContent).toMatch(
      /^Disruption, cause undetermined\. Watch\. Estimated chance/,
    );
    expect(
      document.querySelector('[data-panel="sentence"] [data-verbatim="kind-label"]')?.textContent,
    ).toBe("Disruption, cause undetermined");
    expect(text()).not.toContain("Cause undetermined");
    cleanup();
    mount("FR", 3);
    expect(document.querySelector('[data-panel="sentence"]')?.textContent).toMatch(
      /^Quiet\. Estimated chance/,
    );
  });

  it("shows Open since in UTC with the local time while the episode is open", () => {
    mount("ES", 9);
    expect(document.querySelector('[data-panel="open-since"]')?.textContent).toMatch(
      /^Open since \d\d:\d\d UTC \(\d\d:\d\d Europe\/Madrid\)$/,
    );
    cleanup();
    mount("ES", 2);
    expect(document.querySelector('[data-panel="open-since"]')).toBeNull();
  });

  it("shows Recovering beside the level word", () => {
    const old = iberiaTestBundle.results.ES?.[String(BINS[9])] as ZoneResult;
    mount("ES", 9, patched("ES", 9, { episode: { ...old.episode, recovering: true } }));
    expect(document.querySelector('[data-panel="level"]')?.textContent).toContain("Recovering");
  });

  it("labels every figure provisional and says the figures may change", () => {
    mount("FR", 10);
    expect(text()).toContain("may change as late data arrive");
    expect(document.querySelector('[data-panel="sentence"]')?.textContent).toContain(
      "inferred provisional",
    );
    cleanup();
    mount("FR", 3);
    expect(document.querySelector('[data-panel="headline"]')?.textContent).not.toContain(
      "provisional",
    );
  });

  it("gives the reason when the magnitude is missing and the calibration when it exists", () => {
    mount("ES", 9);
    expect(document.querySelector('[data-panel="magnitude"]')?.textContent).toBe(
      "Magnitude not available: no population figure for this zone",
    );
    cleanup();
    const base = iberiaTestBundle.results.ES?.[String(BINS[9])] as ZoneResult;
    const magnitude = { ...base.pOutage, value: 5.2, unit: "log10 person-hours" as const };
    mount(
      "ES",
      9,
      patched("ES", 9, {
        magnitude,
        magnitudeCalibration: "calibrated",
        magnitudeMissingReason: null,
      }),
    );
    expect(document.querySelector('[data-panel="magnitude"]')?.textContent).toMatch(
      /inferred.* calibrated$/,
    );
    cleanup();
    mount(
      "ES",
      9,
      patched("ES", 9, {
        magnitude,
        magnitudeCalibration: "uncalibrated",
        magnitudeMissingReason: null,
      }),
    );
    expect(document.querySelector('[data-panel="magnitude"]')?.textContent).toMatch(
      / uncalibrated$/,
    );
  });

  it("toggles the hindsight curve with a keyboard-operable switch and keeps the real-time trace", async () => {
    mount("ES", 9);
    const sw = screen.getByRole("switch");
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect(document.querySelector('[data-trace="hindsight"]')).toBeNull();
    sw.focus();
    await userEvent.keyboard("{Enter}");
    expect(ctx.hindsightOn).toBe(true);
    expect(sw).toHaveAttribute("aria-checked", "true");
    expect(document.querySelector('[data-trace="hindsight"]')).not.toBeNull();
    expect(document.querySelector('[data-trace="realtime"]')).not.toBeNull();
  });

  it("shows the note and no chart for No witnesses here, and the no-shape text for a zone without shape", () => {
    mount("ES-CN", 9);
    expect(text()).toContain("No witnesses here");
    expect(document.querySelector("svg")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    cleanup();
    mount("XZ", 9);
    expect(text()).toContain("Not drawn on the map: no shape");
    cleanup();
    mount("ES", 9);
    expect(text()).not.toContain("Not drawn on the map");
  });
});
