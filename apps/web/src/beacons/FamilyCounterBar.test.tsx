import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { Fact, ReplayBundle } from "@flatline/catalog-types";
import { BundleProvider, useBundle } from "../data/BundleContext.js";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { FamilyCounterBar } from "./FamilyCounterBar.js";
import { LayerSwitches } from "./LayerSwitches.js";
import { BeaconLayersProvider } from "./layers.js";

afterEach(cleanup);

const BIN = iberiaTestBundle.bins[3] as number;

function fact(value: number): Fact {
  return {
    value,
    unit: "count",
    sourceId: ["wspr"],
    observedAt: BIN,
    retrievedAt: BIN + 60,
    certainty: "measured",
  };
}

function withCounts(
  counts: Record<string, { expected: Fact | null; silent: Fact | null }>,
): ReplayBundle {
  return {
    ...iberiaTestBundle,
    familyCounts: { ...iberiaTestBundle.familyCounts, [String(BIN)]: counts },
  };
}

function Pick(props: { readonly bin: number }): ReactElement {
  const { setSelectedBin } = useBundle();
  return <button onClick={() => setSelectedBin(props.bin)}>pick</button>;
}

function mount(bundle: ReplayBundle): void {
  render(
    <BundleProvider bundle={bundle}>
      <BeaconLayersProvider>
        <Pick bin={BIN} />
        <FamilyCounterBar />
        <LayerSwitches />
      </BeaconLayersProvider>
    </BundleProvider>,
  );
  fireEvent.click(screen.getByText("pick"));
}

const counter = (family: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(`[data-family="${family}"]`);
  if (el === null) throw new Error(`no counter for ${family}`);
  return el;
};

describe("FamilyCounterBar", () => {
  it("shows both dated figures and keeps attribution in Credits", () => {
    mount(withCounts({ radio: { expected: fact(6294), silent: fact(812) } }));
    const el = counter("radio");
    expect(el.querySelector('[data-part="expected"] .figure-value')?.textContent).toBe("6,294");
    expect(el.querySelector('[data-part="expected"] .figure-unit')?.textContent).toBe("expected");
    expect(el.querySelector('[data-part="silent"] .figure-value')?.textContent).toBe("812");
    expect(el.querySelectorAll("[data-figure=ok]")).toHaveLength(2);
    expect(el.querySelector(".figure-source")).toBeNull();
    expect([...el.querySelectorAll("time")].map((time) => time.getAttribute("datetime"))).toEqual(
      [BIN, BIN].map((bin) => new Date(bin * 1000).toISOString()),
    );
    expect(el.querySelectorAll(".figure-certainty").length).toBe(2);
  });

  it("joins the two parts with no text separator, so a wrapped line never starts with a comma", () => {
    mount(withCounts({ radio: { expected: fact(6294), silent: fact(812) } }));
    const el = counter("radio");
    const parts = el.querySelectorAll(".family-counter-part");
    expect(parts).toHaveLength(2);
    // No text node between the parts: the space between them is the margin of the CSS.
    expect(parts[0]?.nextSibling).toBe(parts[1]);
  });

  it("leaves out a missing silent part instead of showing zero", () => {
    mount(withCounts({ radio: { expected: fact(10), silent: null } }));
    const el = counter("radio");
    expect(within(el).queryByText("silent")).toBeNull();
    expect(el.querySelectorAll(".figure").length).toBe(1);
  });

  it("leaves out a missing expected part", () => {
    mount(withCounts({ radio: { expected: null, silent: fact(4) } }));
    const el = counter("radio");
    expect(within(el).queryByText("expected")).toBeNull();
    expect(el.querySelector('[data-part="silent"] .figure-value')?.textContent).toBe("4");
  });

  it("does not draw a family with neither part", () => {
    mount(
      withCounts({
        radio: { expected: null, silent: null },
        "citizen-sensors": { expected: fact(5), silent: null },
      }),
    );
    expect(document.querySelector('[data-family="radio"]')).toBeNull();
    expect(counter("citizen-sensors")).toBeTruthy();
  });

  it("never uses the word connected", () => {
    mount(withCounts({ radio: { expected: fact(6294), silent: fact(812) } }));
    expect(document.body.textContent?.toLowerCase()).not.toContain("connected");
  });

  it("keeps the counters unchanged when a layer is toggled", () => {
    mount(withCounts({ radio: { expected: fact(6294), silent: fact(812) } }));
    const before = counter("radio").textContent;
    fireEvent.click(screen.getByRole("switch", { name: /radio receivers/i }));
    expect(counter("radio").textContent).toBe(before);
    fireEvent.click(screen.getByRole("switch", { name: /radio receivers/i }));
    expect(counter("radio").textContent).toBe(before);
  });
});
