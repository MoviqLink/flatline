// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReplayBundle } from "@flatline/catalog-types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BundleProvider, useBundle } from "../data/BundleContext.js";
import { PLAY_RATE_MS } from "../settings.js";
import { iberiaTestBundle, iberiaTestBundleDiffers } from "../test-support/iberia-test-bundle.js";
import { TimeBar } from "./TimeBar.js";

const BINS = iberiaTestBundle.bins;
const LAST = BINS.length - 1;
let ctx: ReturnType<typeof useBundle>;
function Probe(): null {
  ctx = useBundle();
  return null;
}
function mount(bundle: ReplayBundle = iberiaTestBundle): void {
  render(
    <BundleProvider bundle={bundle}>
      <Probe />
      <TimeBar />
    </BundleProvider>,
  );
}
const idx = (): number => BINS.indexOf(ctx.selectedBin);
const goTo = (i: number): void => act(() => ctx.setSelectedBin(BINS[i] as number));
const slider = (): HTMLElement => screen.getByRole("slider");
const play = (): HTMLElement => screen.getByRole("button", { name: /^(Play|Pause)$/ });
const advance = (ms: number): void => void act(() => vi.advanceTimersByTime(ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("playback", () => {
  it("does not start by itself", () => {
    mount();
    advance(PLAY_RATE_MS * 5);
    expect(idx()).toBe(0);
    expect(play()).toHaveAttribute("aria-pressed", "false");
  });

  it("is a toggle that advances one bin per PLAY_RATE_MS", () => {
    mount();
    fireEvent.click(play());
    expect(play()).toHaveAttribute("aria-pressed", "true");
    advance(PLAY_RATE_MS - 1);
    expect(idx()).toBe(0);
    advance(1);
    expect(idx()).toBe(1);
    advance(PLAY_RATE_MS);
    expect(idx()).toBe(2);
    fireEvent.click(play());
    expect(play()).toHaveAttribute("aria-pressed", "false");
    advance(PLAY_RATE_MS * 3);
    expect(idx()).toBe(2);
  });

  it("moves the thumb at a constant speed for the length of a step, only while it plays", () => {
    mount();
    const thumb = (): HTMLElement => document.querySelector(".timebar-thumb") as HTMLElement;
    expect(thumb().style.getPropertyValue("--thumb-ms")).toBe("");
    fireEvent.click(play());
    expect(thumb().style.getPropertyValue("--thumb-ms")).toBe(`${PLAY_RATE_MS}ms`);
    expect(thumb().style.getPropertyValue("--thumb-ease")).toBe("linear");
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2" } });
    expect(thumb().style.getPropertyValue("--thumb-ms")).toBe(`${PLAY_RATE_MS / 2}ms`);
    fireEvent.click(play());
    expect(thumb().style.getPropertyValue("--thumb-ms")).toBe("");
    expect(thumb().style.getPropertyValue("--thumb-ease")).toBe("");
  });

  it("stops at the last bin, turns off and does not loop", () => {
    mount();
    goTo(LAST - 1);
    fireEvent.click(play());
    advance(PLAY_RATE_MS);
    expect(idx()).toBe(LAST);
    expect(play()).toHaveAttribute("aria-pressed", "false");
    advance(PLAY_RATE_MS * 5);
    expect(idx()).toBe(LAST);
  });

  it("Play at the last bin stays there", () => {
    mount();
    goTo(LAST);
    fireEvent.click(play());
    expect(play()).toHaveAttribute("aria-pressed", "false");
    advance(PLAY_RATE_MS * 3);
    expect(idx()).toBe(LAST);
  });
});

describe("keyboard and slider", () => {
  it("exposes the slider attributes", () => {
    mount();
    expect(slider()).toHaveAccessibleName("Replay time");
    expect(slider()).toHaveAttribute("aria-valuemin", "0");
    expect(slider()).toHaveAttribute("aria-valuemax", String(LAST));
    expect(slider()).toHaveAttribute("aria-valuenow", "0");
    expect(slider().getAttribute("aria-valuetext")).toMatch(/^\d\d:\d\d UTC \(\d\d:\d\d Europe\//);
  });

  it("moves exactly one bin per key press, and Home and End jump", () => {
    mount();
    fireEvent.keyDown(slider(), { key: "ArrowRight" });
    expect(idx()).toBe(1);
    fireEvent.keyDown(slider(), { key: "ArrowRight" });
    fireEvent.keyDown(slider(), { key: "ArrowLeft" });
    expect(idx()).toBe(1);
    fireEvent.keyDown(slider(), { key: "End" });
    expect(idx()).toBe(LAST);
    fireEvent.keyDown(slider(), { key: "ArrowRight" });
    expect(idx()).toBe(LAST);
    fireEvent.keyDown(slider(), { key: "Home" });
    expect(idx()).toBe(0);
    fireEvent.keyDown(slider(), { key: "ArrowLeft" });
    expect(idx()).toBe(0);
  });
});

describe("onset marks", () => {
  const marks = (): string[] =>
    Array.from(document.querySelectorAll("[data-mark]")).map(
      (e) => e.getAttribute("data-mark") as string,
    );

  it("match: the verified onset only, with UTC and the local time", () => {
    mount();
    expect(marks()).toEqual(["Verified onset"]);
    expect(screen.getByText(/Verified onset:/).textContent).toContain("10:33 UTC (12:33 Europe/");
    expect(screen.queryByText(/Assumed onset/)).toBeNull();
  });

  it("differs: both marks", () => {
    mount(iberiaTestBundleDiffers);
    expect(marks()).toEqual(["Verified onset", "Assumed onset"]);
    expect(screen.getByText(/Verified onset:/).textContent).toContain("10:41 UTC");
    expect(screen.getByText(/Assumed onset:/).textContent).toContain("10:33 UTC");
  });

  it("null verified onset: Assumed onset only", () => {
    const b: ReplayBundle = {
      ...iberiaTestBundle,
      verifiedAccount: {
        ...iberiaTestBundle.verifiedAccount,
        verdict: "no-precise-source",
        verifiedOnsetUtc: null,
      },
    };
    mount(b);
    expect(marks()).toEqual(["Assumed onset"]);
    expect(screen.queryByText(/Verified onset/)).toBeNull();
  });

  it("places the mark with binToPosition (bin 6 of 12)", () => {
    mount();
    const el = document.querySelector("[data-mark]") as HTMLElement;
    expect(parseFloat(el.style.left)).toBeCloseTo((6 / LAST) * 100, 2);
  });
});

describe("local time and Provisional tag", () => {
  it("follows the selected zone (Lisbon versus Madrid)", () => {
    mount();
    act(() => ctx.setSelectedZone("PT"));
    expect(screen.getByText(/Verified onset:/).textContent).toContain("11:33 Europe/Lisbon");
    expect(slider().getAttribute("aria-valuetext")).toContain("Europe/Lisbon");
    act(() => ctx.setSelectedZone("ES"));
    expect(screen.getByText(/Verified onset:/).textContent).toContain("12:33 Europe/Madrid");
  });

  it("uses the first zone of the rail order when none is selected", () => {
    mount();
    goTo(9);
    expect(ctx.selectedZone).toBeNull();
    expect(slider().getAttribute("aria-valuetext")).toContain("Europe/Madrid");
  });

  it("shows Provisional only while a result of the current bin is provisional", () => {
    mount();
    goTo(8);
    expect(screen.queryByText("Provisional")).toBeNull();
    goTo(9);
    expect(screen.getByText("Provisional")).toBeInTheDocument();
  });
});
