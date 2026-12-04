// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReplayBundle, ZoneResult } from "@flatline/catalog-types";
import { afterEach, describe, expect, it } from "vitest";
import { BundleProvider, useBundle } from "../data/BundleContext.js";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { MiniTrace, segments } from "./MiniTrace.js";
import { Rail } from "./Rail.js";

const BINS = iberiaTestBundle.bins;
const bin = (i: number): number => BINS[i] as number;
afterEach(cleanup);
let ctx: ReturnType<typeof useBundle>;
function Probe(): null {
  ctx = useBundle();
  return null;
}
function mount(bundle: ReplayBundle = iberiaTestBundle, countryCodes?: string[]): void {
  render(
    <BundleProvider bundle={bundle}>
      <Probe />
      {countryCodes === undefined ? <Rail /> : <Rail countryCodes={countryCodes} />}
    </BundleProvider>,
  );
}
const goTo = (i: number): void => act(() => ctx.setSelectedBin(bin(i)));
const row = (zone: string): HTMLElement =>
  document.querySelector(`[data-zone="${zone}"]`) as HTMLElement;
const order = (): string[] =>
  Array.from(document.querySelectorAll("[data-zone]")).map(
    (e) => e.getAttribute("data-zone") as string,
  );

describe("Rail rows", () => {
  it("shows the level words and the probability with no interval", () => {
    mount();
    goTo(9);
    expect(within(row("ES")).getByText("Confirmed")).toBeInTheDocument();
    expect(within(row("PT")).getByText("Watch")).toBeInTheDocument();
    expect(within(row("FR")).getByText("Quiet")).toBeInTheDocument();
    expect(row("ES").textContent).toContain("98 % estimated chance of disruption");
    expect(row("ES").textContent).not.toMatch(/\d\.\d\d \(\d\.\d\d to/);
  });

  it("shows a hatched zone with its text only, sorted last, never Quiet", () => {
    mount();
    goTo(9);
    expect(row("ES-CN").textContent).toContain("No witnesses here");
    expect(row("ES-IB").textContent).toContain("No data");
    for (const z of ["ES-CN", "ES-IB"]) {
      expect(row(z).textContent).not.toContain("Quiet");
      expect(row(z).querySelector("svg")).toBeNull();
      expect(row(z).textContent).not.toMatch(/\d\.\d\d/);
    }
    expect(order().slice(-2)).toEqual(["ES-CN", "ES-IB"]);
  });

  it("tags provisional and recovering rows", () => {
    const es = (iberiaTestBundle.results.ES as Record<string, ZoneResult>)[
      String(bin(9))
    ] as ZoneResult;
    const bundle: ReplayBundle = {
      ...iberiaTestBundle,
      results: {
        ...iberiaTestBundle.results,
        ES: {
          ...iberiaTestBundle.results.ES,
          [String(bin(9))]: { ...es, episode: { ...es.episode, recovering: true } },
        },
      },
    };
    mount(bundle);
    goTo(9);
    expect(within(row("FR")).getByText("Provisional")).toBeInTheDocument();
    expect(within(row("ES")).getByText("Recovering")).toBeInTheDocument();
    expect(within(row("PT")).queryByText("Provisional")).toBeNull();
  });

  it("marks a zone without a shape and still lists it", () => {
    mount(iberiaTestBundle, ["ES", "PT", "FR", "ES-CN", "ES-IB"]);
    expect(row("XZ").textContent).toContain("Not drawn on the map: no shape");
    expect(row("ES").textContent).not.toContain("no shape");
  });

  it("re-orders when the bin changes", () => {
    mount();
    goTo(0);
    const early = order();
    goTo(9);
    const late = order();
    expect(late.slice(0, 2)).toEqual(["ES", "PT"]);
    expect(early).not.toEqual(late);
  });

  it("gives every trace a text summary", () => {
    mount();
    goTo(9);
    const svg = row("ES").querySelector("svg") as SVGElement;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("aria-label")).toBeNull();
    expect(row("ES").textContent).toMatch(/first .* last .* lowest/);
    expect(row("ES").textContent).toMatch(/lowest 0\.\d\d/);
  });

  it("shows only the bins that exist when fewer than six hours", () => {
    mount();
    goTo(2);
    const trace = row("ES").querySelector("svg polyline") as SVGElement;
    expect(trace.getAttribute("points")?.split(" ")).toHaveLength(3);
  });
});

describe("Rail keyboard and selection", () => {
  it("moves focus with arrows and selects with Enter", async () => {
    const user = userEvent.setup();
    mount();
    goTo(9);
    const buttons = document.querySelectorAll<HTMLElement>("[data-rail-button]");
    (buttons[0] as HTMLElement).focus();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(buttons[1]);
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(document.activeElement).toBe(buttons[0]);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(ctx.selectedZone).toBe(order()[1]);
    expect(screen.getByRole("list")).toBeInTheDocument();
  });
});

describe("MiniTrace gaps", () => {
  it("breaks the line at a null and at a missing bin", () => {
    const runs = segments([
      { t: 0, value: 0.1 },
      { t: 300, value: null },
      { t: 600, value: 0.2 },
      { t: 900, value: 0.3 },
      { t: 1800, value: 0.4 },
    ]);
    expect(runs.map((r) => r.length)).toEqual([1, 2, 1]);
  });

  it("draws one run per segment", () => {
    render(
      <MiniTrace
        from={0}
        to={900}
        points={[
          { t: 0, value: 0.5 },
          { t: 300, value: null },
          { t: 600, value: 0.5 },
          { t: 900, value: 0.6 },
        ]}
      />,
    );
    expect(document.querySelectorAll("circle")).toHaveLength(1);
    expect(document.querySelectorAll("polyline")).toHaveLength(1);
  });
});
