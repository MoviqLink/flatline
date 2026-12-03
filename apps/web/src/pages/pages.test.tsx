// Every page: one h1, its opening sentence, its closing button, at most seven figures in view.
import { act, cleanup, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NEXT_STEP, PAGE_TEXT, type PageKey } from "../copy/pages.js";
import { findForbiddenWords } from "../copy/word-rule.js";
import { mountAt, stateWith, T } from "../test-support/live-state.js";

vi.mock("../map/Map.js", () => ({ default: () => <div data-testid="fake-map" /> }));
afterEach(cleanup);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

const PAGES: readonly (readonly [string, PageKey])[] = [
  ["/", "overview"],
  ["/grid", "grid"],
  ["/devices", "devices"],
  ["/history", "history"],
  ["/history/iberia-test", "replay"],
  ["/scoreboard", "scoreboard"],
  ["/radio", "radio"],
  ["/agents", "agents"],
  ["/sources", "sources"],
  ["/nowhere", "not-found"],
];

/** Figures in view: not inside a closed details, and a list of rows counts as one block. */
export function figuresInView(root: Element): number {
  return [...root.querySelectorAll("[data-figure]")].filter(
    (el) => el.closest("details:not([open])") === null && el.closest("li") === null,
  ).length;
}

const STATES = [
  ["fresh", stateWith(["confirmed", "watch", "none", "no_reading"])],
  ["absent", null],
] as const;

describe.each(STATES)("every page with a %s reading", (_name, state) => {
  it.each(PAGES)(
    "%s has one h1, its opening sentence, its next step and at most seven figures",
    async (path, key) => {
      const { container } = mountAt(path, state);
      await settle();
      await waitFor(() => expect(container.querySelectorAll("h1")).toHaveLength(1));
      const opening = container.querySelector("[data-opening]")?.textContent;
      expect(opening).toBe(PAGE_TEXT[key].opening);
      const next = NEXT_STEP[key];
      const buttons = [...container.querySelectorAll("[data-next-step]")];
      expect(buttons.map((b) => b.getAttribute("href"))).toEqual(
        next === undefined ? [] : [next.to],
      );
      expect(figuresInView(container)).toBeLessThanOrEqual(7);
      expect(findForbiddenWords(container)).toEqual([]);
      expect(document.title).toBe(`${PAGE_TEXT[key].title} · Flatline`);
    },
  );
});

describe("a stale reading", () => {
  it("never renders a level as current", async () => {
    const old = stateWith(["confirmed", "watch"]);
    const s = { ...old, reading: { ...old.reading, generatedAt: "2020-01-01T00:00:00Z" } };
    const { container } = mountAt("/", s);
    await waitFor(() => expect(container.textContent).toContain("The live reading is stale."));
    expect(container.querySelector("h1")?.textContent).toBe("The live reading is stale.");
    const chips = [...container.querySelectorAll(".chip[data-level]")];
    expect(chips.length).toBeGreaterThan(0);
    for (const c of chips) {
      expect(c.getAttribute("data-grey")).toBe("true");
      expect(c.textContent).toMatch(/\(stale\)$/);
    }
  });
});

describe("the overview", () => {
  it("states the hero for two and for four zones above normal", async () => {
    const two = mountAt("/", stateWith(["watch", "watch", "none"]));
    await waitFor(() =>
      expect(two.container.querySelector("h1")?.textContent).toBe(
        "Something is wrong in Spain and Portugal. Not confirmed yet.",
      ),
    );
    cleanup();
    const four = mountAt("/", stateWith(["confirmed", "confirmed", "confirmed", "confirmed"]));
    await waitFor(() =>
      expect(four.container.querySelector("h1")?.textContent).toBe(
        "Power outage confirmed in Spain, Portugal and 2 more.",
      ),
    );
  });
  it("says no reading, never normal, for a zone without one, and keeps the hero image credit", async () => {
    const { container } = mountAt("/", stateWith(["none", "no_reading"]));
    await waitFor(() => expect(container.querySelector('[data-zone="PT"]')).not.toBeNull());
    expect(container.querySelector('[data-zone="PT"]')?.textContent).toContain("No reading");
    expect(container.querySelector('[data-zone="PT"]')?.textContent).not.toContain("Normal");
    expect(container.textContent).toContain("Real positions of public devices on the night Earth.");
  });
  it("shows eight of twenty zones and the control", async () => {
    const { container, getByRole } = mountAt(
      "/",
      stateWith(Array.from({ length: 20 }, () => "none")),
    );
    await waitFor(() => expect(container.querySelectorAll(".zone-list li")).toHaveLength(8));
    expect(getByRole("button", { name: "Show all 20" })).toBeInTheDocument();
  });
});

describe("what a first-time visitor reads", () => {
  it("offers the hero picture in three widths for each kind of screen", async () => {
    const { container } = mountAt("/", stateWith(["none"]));
    await waitFor(() => expect(container.querySelector(".hero-image")).not.toBeNull());
    const img = container.querySelector(".hero-image");
    const source = container.querySelector(".hero-picture source");
    for (const w of ["1920", "3840", "5760"])
      expect(img?.getAttribute("srcset")).toContain(`/hero/earth-${w}.webp ${w}w`);
    for (const w of ["808", "1616", "2424"])
      expect(source?.getAttribute("srcset")).toContain(`/hero/earth-${w}.webp ${w}w`);
    expect(img?.getAttribute("sizes")).toContain("vh");
    expect(source?.getAttribute("sizes")).toContain("vh");
  });
  it("draws each term of the key as its mark, its word and its meaning", async () => {
    const { container } = mountAt("/", stateWith(["none"]));
    await waitFor(() => expect(container.querySelector(".glossary")).not.toBeNull());
    const entries = [...container.querySelectorAll(".glossary > div")];
    expect(entries.map((e) => e.getAttribute("data-term"))).toEqual([
      "watch",
      "confirmed",
      "darkShare",
    ]);
    for (const e of entries) {
      expect(e.querySelector("dt .glossary-mark")).not.toBeNull();
      expect(e.querySelector("dd")?.textContent).not.toBe("");
    }
    expect(entries[0]?.querySelector("dt")?.textContent).toBe("Watch");
  });
  it("lists the three kinds of devices and says which the live reading has", async () => {
    const { container } = mountAt("/devices", stateWith(["none"]));
    await waitFor(() => expect(container.querySelector(".family-notes")).not.toBeNull());
    const rows = [...container.querySelectorAll(".family-notes > li")];
    const each = (pick: (row: Element) => string | null | undefined) => rows.map(pick);
    expect(each((r) => r.querySelector(".zone-name")?.textContent)).toEqual([
      "Internet probes",
      "Air sensors",
      "Radio receivers",
    ]);
    expect(each((r) => r.querySelector(".chip")?.textContent)).toEqual([
      "Live",
      "Replay only",
      "Replay only",
    ]);
    expect(each((r) => r.querySelector("a")?.getAttribute("href") ?? null)).toEqual([
      null,
      "/history/iberia",
      "/history/iberia",
    ]);
  });
  it("reads a grid card in plain words and whole megawatts", async () => {
    const { container } = mountAt("/grid", stateWith(["none"]));
    await waitFor(() => expect(container.querySelector(".card")).not.toBeNull());
    const card = container.querySelector(".card")?.textContent ?? "";
    for (const words of ["Using now", "20,000", "Usual level", "25,000", "80 % of usual"])
      expect(card).toContain(words);
    expect(container.querySelector(".spark-ends")?.textContent).toBe("8 hours agonow");
    expect(container.querySelector(".spark-key")?.textContent).toBe("UseUsual level");
  });
  it("marks a grid figure older than its source allows as late, after the ones that count", async () => {
    // ree is trusted for 15 minutes and energy-charts for 30 (the witness registry).
    const feed = (source: string, age: number, ratio: number) => {
      const fact = (value: number, unit: string) => ({
        value,
        unit,
        sourceId: [source],
        observedAt: T - age,
        retrievedAt: T,
        certainty: "official" as const,
      });
      return {
        operatorFeed: true,
        family: "grid",
        demand: fact(25000 * ratio, "megawatts"),
        reference: fact(25000, "megawatts"),
        baseline: null,
        ratio: fact(ratio, "ratio"),
        series: [{ t: T - age, value: 25000 * ratio }],
      };
    };
    const state = stateWith(["none", "none", "none"]);
    const grid = state.grid as Record<string, unknown>;
    grid["ES"] = feed("ree", 600, 0.97);
    grid["PT"] = feed("energy-charts", 9900, 0.3);
    grid["FR"] = feed("energy-charts", 1800, 0.9);
    const { container } = mountAt("/grid", state);
    await waitFor(() => expect(container.querySelectorAll(".card").length).toBe(3));
    const cards = [...container.querySelectorAll(".card")];
    expect(cards.map((c) => c.querySelector("h3")?.textContent)).toEqual([
      "France",
      "Spain",
      "Portugal",
    ]);
    expect(cards.map((c) => c.getAttribute("data-late"))).toEqual(["false", "false", "true"]);
    expect(cards[1]?.textContent).toContain("Using now");
    expect(cards[1]?.textContent).toContain("97 % of usual");
    const late = cards[2]?.textContent ?? "";
    for (const words of ["Last figure", "7,500", "Late figure", "Published 2 h 45 min before"])
      expect(late).toContain(words);
    expect(late).not.toMatch(/Using now|of usual/);
    expect(cards[2]?.querySelector(".bar")).toBeNull();
  });
});
