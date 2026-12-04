// Every page has one h1 and an opening sentence, with at most seven figures in view.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PAGE_TEXT, type PageKey } from "../copy/pages.js";
import { powerAtTime } from "./grid/PowerAtTime.js";
import { findForbiddenWords } from "../copy/word-rule.js";
import { liveFetch, mountAt, stateWith, T } from "../test-support/live-state.js";

import { App } from "../App.js";

vi.mock("../map/Map.js", () => ({ default: () => <div data-testid="fake-map" /> }));
afterEach(cleanup);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

async function openCountry(container: HTMLElement, code: string): Promise<HTMLElement> {
  const link = container.querySelector<HTMLElement>(`.country-directory a[href="/grid/${code}"]`);
  if (!link) throw new Error(`Missing country link ${code}`);
  act(() => link.click());
  const block = await waitFor(() => {
    const power = container.querySelector<HTMLElement>('[data-block="power"]');
    expect(power).not.toBeNull();
    return power!;
  });
  const result = block.cloneNode(true) as HTMLElement;
  act(() => container.querySelector<HTMLElement>("a.country-back")?.click());
  await waitFor(() => expect(container.querySelector(".country-directory")).not.toBeNull());
  return result;
}

const PAGES: readonly (readonly [string, PageKey])[] = [
  ["/", "overview"],
  ["/incidencias", "incidents"],
  ["/grid", "grid"],
  ["/devices", "devices"],
  ["/history", "history"],
  ["/history/iberia-test", "replay"],
  ["/scoreboard", "scoreboard"],
  ["/radio", "radio"],
  ["/agents", "agents"],
  ["/sources", "sources"],
  ["/contacto", "contact"],
  ["/privacidad", "privacy"],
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
    "%s has one h1, its opening sentence and at most seven figures",
    async (path, key) => {
      const { container } = mountAt(path, state);
      await settle();
      await waitFor(() => expect(container.querySelectorAll("h1")).toHaveLength(1));
      const opening = container.querySelector("[data-opening]")?.textContent;
      expect(opening).toBe(PAGE_TEXT[key].opening);
      expect(container.querySelector("[data-next-step]")).toBeNull();
      expect(
        [...container.querySelectorAll(".site-footer a")].map((a) => a.getAttribute("href")),
      ).toEqual(["/sources", "/contacto", "/privacidad"]);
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
    const { container } = mountAt("/incidencias", s);
    await waitFor(() =>
      expect(container.querySelector(".status-pill")).toHaveTextContent("Update pending"),
    );
    expect(container.querySelector("h1")?.textContent).toBe("World power grid");
    fireEvent.change(container.querySelector(".incident-controls select")!, {
      target: { value: "ES" },
    });
    const country = container.querySelector('.zone-card[data-zone="ES"]');
    expect(country).toHaveAttribute("data-signal", "unknown");
    expect(country?.querySelector(".chip")).toHaveTextContent("Confirmed (stale)");
    expect(country?.querySelector(".bar")).toBeNull();
  });
});

describe("the incidents dashboard", () => {
  it("summarizes two and four zones above normal", async () => {
    const two = mountAt("/incidencias", stateWith(["watch", "watch", "none"]));
    await waitFor(() =>
      expect(two.container.querySelector(".incident-list [role=status]")?.textContent).toBe(
        "Something is wrong in Spain and Portugal. Not confirmed yet.",
      ),
    );
    cleanup();
    const four = mountAt(
      "/incidencias",
      stateWith(["confirmed", "confirmed", "confirmed", "confirmed"]),
    );
    await waitFor(() =>
      expect(four.container.querySelector(".incident-list [role=status]")?.textContent).toBe(
        "Power outage confirmed in Spain, Portugal and 2 more.",
      ),
    );
  });
  it("says no reading for a zone without one", async () => {
    const { container } = mountAt("/incidencias", stateWith(["none", "no_reading"]));
    const select = container.querySelector(".incident-controls select")!;
    fireEvent.change(select, { target: { value: "PT" } });
    const country = await waitFor(() => {
      const row = container.querySelector('.zone-card[data-zone="PT"]');
      expect(row).toBeInTheDocument();
      return row;
    });
    expect(country).toHaveTextContent("No reading");
    expect(country).toHaveAttribute("data-signal", "unknown");
  });
  it("lists the monitored countries alphabetically in pages of six", () => {
    const { container, getByRole } = mountAt("/incidencias", null);
    const names = () =>
      [...container.querySelectorAll(".zone-cards .zone-name")].map((row) => row.textContent);
    expect(names()).toEqual(["Austria", "Belgium", "Bulgaria", "Croatia", "Cyprus", "Czechia"]);
    expect(getByRole("button", { name: "Previous page" })).toBeDisabled();
    fireEvent.click(getByRole("button", { name: "Next page" }));
    expect(names()).toEqual(["Denmark", "Estonia", "Finland", "France", "Germany", "Greece"]);
    expect(getByRole("button", { name: "Country page 2" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(getByRole("button", { name: "Country page 5" }));
    expect(names()).toEqual([
      "Slovenia",
      "Spain",
      "Sweden",
      "Switzerland",
      "United Kingdom",
      "United States",
    ]);
    expect(getByRole("button", { name: "Next page" })).toBeDisabled();
  });
});

describe("what a first-time visitor reads", () => {
  it("loads the responsive hero mesh and links its highlighted nodes to country maps", async () => {
    const base = liveFetch(stateWith(["none"]));
    const fetchImpl = (url: string) =>
      url === "/monitor/v1/status.json"
        ? Promise.resolve(Response.json({ countries: ["ES"] }))
        : base(url);
    window.history.replaceState(null, "", "/");
    const { container, getByRole } = render(<App fetchImpl={fetchImpl} />);
    const image = container.querySelector(".hero-image");
    expect(image?.getAttribute("srcset")).toContain("/hero/mesh-930.webp 930w");
    expect(image?.getAttribute("srcset")).toContain("/hero/mesh-1862.webp 1862w");
    const link = getByRole("link", { name: "Open the mesh for Spain" });
    expect(link).toHaveAttribute("href", "/mapa/ES");
    act(() => link.click());
    await waitFor(() => expect(container.querySelector(".territorial-operations")).not.toBeNull());
    await waitFor(() => expect(container.querySelector("iframe")).not.toBeNull());
    expect(window.location.pathname).toBe("/mapa/ES");
  });
  it("sends the visitor to the country page of the public site when there is no local monitor", async () => {
    mountAt("/mapa/ES", stateWith(["none"]));
    await waitFor(() => expect(window.location.pathname).toBe("/grid/ES"));
  });
  it("shows a legend with the four states used on the incidents map", () => {
    const { getByRole } = mountAt("/incidencias", stateWith(["none"]));
    const key = getByRole("list", { name: "Map legend" });
    expect([...key.children].map((entry) => entry.textContent)).toEqual([
      "Stable",
      "Watch",
      "Confirmed",
      "No reading",
    ]);
  });
  it("uses the share of reporting devices for the figure and the bar", async () => {
    const { container } = mountAt("/incidencias", stateWith(["none", "watch"]));
    const select = container.querySelector(".incident-controls select")!;
    fireEvent.change(select, { target: { value: "ES" } });
    const card = (zone: string) => container.querySelector(`.zone-card[data-zone="${zone}"]`);
    await waitFor(() => expect(card("ES")).toHaveTextContent("9 of 10 devices reporting"));
    expect(card("ES")).toHaveAttribute("data-signal", "normal");
    expect(card("ES")?.querySelector(".zone-meter-label strong")).toHaveTextContent("90 %");
    expect(card("ES")?.querySelector(".bar > span")).toHaveStyle({ width: "90%" });
    fireEvent.change(select, { target: { value: "PT" } });
    await waitFor(() => expect(card("PT")).toHaveAttribute("data-signal", "alert"));
    expect(card("PT")).toHaveTextContent("40 % dark, estimated");
    expect(card("PT")?.querySelector(".bar")).toBeNull();
  });
  it("lists the device networks and says which the live reading has", async () => {
    const { container } = mountAt("/devices", stateWith(["none"]));
    await waitFor(() => expect(container.querySelector(".family-notes")).not.toBeNull());
    const rows = [...container.querySelectorAll(".family-notes > li")];
    expect(rows.map((row) => row.querySelector(".zone-name")?.textContent)).toEqual([
      "Internet probes",
    ]);
    expect(rows[0]?.querySelector(".chip")).toHaveTextContent("Live");
    expect(rows[0]?.querySelector(".chip")).toHaveAttribute("data-status", "live");
    expect(screen.getByRole("link", { name: /replay of the Iberian blackout/ })).toHaveAttribute(
      "href",
      "/history/iberia",
    );
  });
  it("places the device summary above the atlas and shows only one selected country's counts", async () => {
    const { container } = mountAt("/devices", stateWith(["none", "none", "none"]));
    const picker = await waitFor(() => {
      const field = container.querySelector<HTMLButtonElement>(
        ".zone-bars .country-picker-trigger",
      );
      expect(field).not.toBeNull();
      return field!;
    });
    const blocks = [
      ...container.querySelectorAll(".counters, .family-notes, .territory-map, .zone-bars"),
    ];
    expect(blocks.map((block) => block.classList.toString())).toEqual([
      "counters",
      "rows family-notes",
      "card territory-map",
      "card zone-bars",
    ]);

    expect(picker).toHaveTextContent("France");
    fireEvent.click(picker);
    expect(
      [...container.querySelectorAll(".zone-bars [data-country-option]")].map((option) =>
        option.getAttribute("data-country-option"),
      ),
    ).toEqual(["FR", "PT", "ES"]);
    fireEvent.click(container.querySelector(".zone-bars [data-country-option=ES]")!);
    const summaries = container.querySelectorAll(".zone-bars [data-device-country]");
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toHaveTextContent("9 of 10 reporting · 90 %");
    expect(summaries[0]?.querySelector(".bar")).toBeTruthy();
    fireEvent.click(picker);
    fireEvent.change(container.querySelector(".zone-bars input[type=search]")!, {
      target: { value: "Portugal" },
    });
    expect(container.querySelectorAll(".zone-bars [data-country-option]")).toHaveLength(1);
    fireEvent.click(container.querySelector(".zone-bars [data-country-option=PT]")!);
    expect(container.querySelector(".zone-bars [data-device-country]")).toHaveTextContent(
      "No local device count is available.",
    );
  });
  it.each(["/grid/ES", "/grid/ES?section=satellite"])(
    "shows every topic in reading order at %s",
    async (url) => {
      const { container } = mountAt(url, stateWith(["none"]));
      await waitFor(() => {
        const topics = [...container.querySelectorAll(".country-topic > h2")];
        expect(topics.map((node) => node.textContent)).toEqual([
          "Power grid",
          "Flatline node network",
        ]);
        for (const topic of topics) expect(topic).toBeVisible();
      });
      expect(
        container.querySelector('.country-choice, .country-tools, [href*="?section="]'),
      ).toBeNull();
    },
  );
  it("keeps the territory accessible without a live detector reading", async () => {
    const { container } = mountAt("/grid/DE", null);
    await waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("Germany"));
    expect(container.querySelector("#country-devices")).toHaveTextContent("Flatline node network");
    const map = container.querySelector(".territory-map");
    expect(map?.querySelector(".territory-board")).not.toBeNull();
    expect(map?.querySelector(".world-device-atlas")).toBeNull();
    expect(map?.querySelector("button.territory-world")).toHaveTextContent("World");
    expect(map?.querySelector(".territory-toolbar")?.textContent).toBe(
      "▼ Fewer probes reporting in the area▲ More area reports■ Area count unchanged◇ No observation or comparison",
    );
    expect(map?.querySelector("details")).toBeNull();
    expect(container.querySelector(".country-heading .chip")).toHaveTextContent("No reading");
  });
  it("opens Austria on the monitor's live nodes and reserves the dated inventory for History", async () => {
    const now = Math.floor(Date.now() / 1000);
    const probe = {
      latitude: 48.21,
      longitude: 16.37,
      family: "ripe-atlas-probe",
      sourceId: "ripe-atlas",
      state: "connected",
      observedAt: now - 60,
      validUntil: now + 600,
    };
    const archiveDate = Math.floor(Date.parse("2026-12-03T00:00:00Z") / 1000);
    const fake = liveFetch(null);
    const fetchImpl = vi.fn((url: string) => {
      if (url === "/monitor/v1/countries/AT.json")
        return Promise.resolve(
          Response.json({
            countryCode: "AT",
            mode: "live",
            generatedAt: now - 10,
            nodes: { "live-probe": probe },
          }),
        );
      if (url === "/territory/v1/countries/AT.json")
        return Promise.resolve(
          Response.json({
            schemaVersion: 1,
            countryCode: "AT",
            cutoffAt: archiveDate,
            sources: [{ id: "ripe-atlas", label: "RIPE Atlas" }],
            nodes: [
              {
                ...probe,
                id: "historic-probe",
                locationPrecision: "published-probe",
                lastObservedAt: archiveDate,
                observations: [
                  {
                    observedAt: archiveDate,
                    timePrecision: "day",
                    metrics: { inventoryConnected: 1 },
                  },
                ],
              },
            ],
          }),
        );
      return fake(url);
    });

    window.history.replaceState(null, "", "/grid/AT");
    const { container } = render(<App fetchImpl={fetchImpl} />);
    const point = await waitFor(() => {
      const current = container.querySelector('[data-device-id="live-probe"]');
      expect(current).toHaveAttribute("data-state", "reporting");
      return current!;
    });
    expect(fetchImpl.mock.calls.some(([url]) => url === "/territory/v1/countries/AT.json")).toBe(
      false,
    );
    fireEvent.click(point);
    const card = container.querySelector(".atlas-card");
    expect(card).toHaveTextContent("Last monitor observation");
    expect(card?.querySelector("time")).toHaveAttribute(
      "datetime",
      new Date(probe.observedAt * 1000).toISOString(),
    );

    const history = container.querySelector<HTMLDetailsElement>('[data-block="history"]')!;
    fireEvent.click(history.querySelector("summary")!);
    const inventory = history.querySelector<HTMLDetailsElement>("dl + details")!;
    inventory.open = true;
    fireEvent(inventory, new Event("toggle"));
    await waitFor(() => expect(inventory).toHaveTextContent("Inventory snapshot · 2026-12-03 UTC"));
    expect(inventory.querySelector('[data-device-id="historic-probe"]')).not.toBeNull();
    expect(container.querySelector('.node-map-panel [data-device-id="historic-probe"]')).toBeNull();
  });
  it("matches the map time to actual electricity observations including zero and preserves gaps", () => {
    const grid = stateWith(["none"]).grid.ES!;
    if (!grid.operatorFeed) throw Error("missing operator feed");
    const measured = {
      ...grid,
      series: [
        { t: T - 600, value: 0 },
        { t: T, value: null },
      ],
      generation: {
        total: { ...grid.demand, value: 19000, observedAt: T - 900 },
        sources: [],
      },
    };
    expect(powerAtTime(measured, T - 600)).toEqual({ demand: 0, generation: null });
    expect(powerAtTime(measured, T - 900)).toEqual({ demand: null, generation: 19000 });
    expect(powerAtTime(measured, T)).toEqual({ demand: null, generation: null });
    expect(powerAtTime(undefined, T)).toEqual({ demand: null, generation: null });
  });
  it("shows a compact demand card with the timestamp and opens the figure details on request", async () => {
    const { container } = mountAt("/grid/ES", stateWith(["none"]));
    await waitFor(() => expect(container.querySelector('[data-block="power"]')).not.toBeNull());
    const card = container.querySelector('[data-block="power"]')!;
    expect(card.querySelector("h3")?.textContent).toBe("Electricity demand");
    expect(card.querySelector(".flow-power-amount")?.textContent).toBe("20,000 MW");
    expect(card.querySelector('[data-power="time"] time')?.textContent).toMatch(
      /^Latest reading: .* UTC$/,
    );
    expect([...card.querySelectorAll(".spark-ends time")].map((e) => e.textContent)).toEqual([
      "09:50 UTC",
      "09:55 UTC",
    ]);
    const detail = card.querySelector("details")!;
    expect(detail.open).toBe(false);
    expect(detail.querySelector("summary")?.textContent).toBe("Source and validity");
    for (const words of ["Usual level", "25,000 MW", "80 % of usual"])
      expect(detail.textContent).toContain(words);
  });
  it("keeps all countries in one alphabetical directory and dates each demand figure on its page", async () => {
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
    await waitFor(() =>
      expect(container.querySelector('.country-directory a[href="/grid/FR"]')).not.toBeNull(),
    );
    const links = [...container.querySelectorAll(".country-directory a")].map((a) =>
      a.getAttribute("href"),
    );
    expect(links.filter((href) => ["/grid/FR", "/grid/ES", "/grid/PT"].includes(href!))).toEqual([
      "/grid/FR",
      "/grid/PT",
      "/grid/ES",
    ]);
    expect(links).toContain("/grid/AT");
    const france = await openCountry(container, "FR");
    const spain = await openCountry(container, "ES");
    const portugal = await openCountry(container, "PT");
    expect(spain.textContent).toContain("97 % of usual");
    expect(france.querySelector("time")).not.toBeNull();
    expect(portugal.dataset.late).toBe("true");
    for (const words of ["Electricity demand", "7,500 MW", "Latest reading: 07:15 UTC"])
      expect(portugal.textContent).toContain(words);
    expect(portugal.textContent).not.toMatch(/Using now|of usual/);
    expect(portugal.querySelector(".bar")).toBeNull();
  });
  it("lists where the electricity comes from, the largest source first, and marks a late list", async () => {
    const power = (value: number, age: number) => ({
      value,
      unit: "megawatts",
      sourceId: ["energy-charts"],
      observedAt: T - age,
      retrievedAt: T,
      certainty: "official" as const,
    });
    const mix = (age: number, megawatts: Record<string, number>) => ({
      sources: Object.entries(megawatts).map(([name, v]) => ({ name, power: power(v, age) })),
      total: power(
        Object.values(megawatts).reduce((s, v) => s + Math.max(0, v), 0),
        age,
      ),
    });
    const state = stateWith(["none", "none", "none", "none"]);
    const grid = state.grid as Record<string, unknown>;
    const feed = grid["ES"] as Record<string, unknown>;
    const many = { Nuclear: 300, Solar: 200, Biomass: 150, Waste: 120, Geothermal: 100 };
    grid["ES"] = {
      ...feed,
      generation: mix(900, {
        "Fossil gas": 6000,
        "Wind onshore": 3000,
        ...many,
        a: 60,
        b: 40,
        c: 30,
      }),
    };
    grid["PT"] = {
      ...feed,
      generation: mix(7200, {
        Solar: 0,
        "Hydro pumped storage": -50,
        "Fossil oil": 1,
        Nuclear: 999,
      }),
    };
    grid["FR"] = { ...feed, generation: null };
    grid["IT"] = { ...feed };
    const { container } = mountAt("/grid", state);
    await waitFor(() =>
      expect(container.querySelector('.country-directory a[href="/grid/IT"]')).not.toBeNull(),
    );
    const cards = new Map<string, HTMLElement>();
    for (const [code, name] of [
      ["ES", "Spain"],
      ["PT", "Portugal"],
      ["FR", "France"],
      ["IT", "Italy"],
    ] as const) {
      cards.set(name, await openCountry(container, code));
    }
    const card = (name: string) => cards.get(name);
    const rows = (name: string) =>
      [...(card(name)?.querySelectorAll(".mix-rows > li") ?? [])].map((li) => li.textContent);
    expect(rows("Spain")).toEqual([
      "Gas60 %",
      "Wind onshore30 %",
      "Nuclear3 %",
      "Solar2 %",
      "Other sources5 %",
    ]);
    const spain = card("Spain")?.querySelector(".mix");
    expect(spain?.getAttribute("data-late")).toBe("false");
    expect(spain?.querySelector("h3")?.textContent).toBe("Generation");
    expect(spain?.querySelector(".flow-power-amount")?.textContent).toBe("10,000 MW");
    expect(spain?.querySelector('[data-mix="time"] time')?.textContent).toBe(
      "Latest reading: 09:45 UTC",
    );
    expect(spain?.querySelectorAll(".stacked-bar > span")).toHaveLength(5);
    expect(spain?.querySelector<HTMLElement>(".stacked-bar > span")?.style.width).toBe("60%");
    const detail = spain?.querySelector("details");
    expect(detail?.open).toBe(false);
    expect(detail?.textContent).toContain("Published megawatts");
    expect(detail?.textContent).not.toContain("Rounded percentages may add up");
    expect(detail?.querySelector('[data-mix="values"]')?.textContent).toContain("Gas6,000 MW");
    expect(rows("Portugal")).toEqual(["Nuclear>99 %", "Oil<1 %"]);
    const late = card("Portugal")?.querySelector(".mix");
    expect(late?.getAttribute("data-late")).toBe("true");
    expect(late?.querySelector('[data-mix="time"] time')?.textContent).toBe(
      "Latest reading: 08:00 UTC",
    );
    expect(late?.querySelector("details[open]")).toBeNull();
    expect(late?.querySelector("details")?.textContent).not.toContain(
      "The source's time limit has passed.",
    );
    expect(card("France")?.querySelector(".mix")?.textContent).toContain(
      "No generation was published",
    );
    expect(card("Italy")?.querySelector(".mix")).toBeNull();
    expect(container.querySelector(".country-directory")).not.toBeNull();
  });
  it("opens the same two country sections from the map, with national figures and local connection history", async () => {
    const at = { sourceId: ["ripe-atlas"], observedAt: T - 300, retrievedAt: T };
    const n = (value: number, unit = "count") => ({ ...at, value, unit, certainty: "measured" });
    const drops = {
      drops: n(3),
      short: n(2),
      connected: n(0.9996, "share"),
      perHour: [0, 0, 1, 0, 0, 2, 0, 0],
      peak: { bin: T - 3600, count: 2 },
      areas: [],
    };
    const base = stateWith(["none", "none"]);
    const state = {
      ...base,
      devices: {
        ...base.devices,
        radio: {
          label: "Worldwide only",
          worldwide: { reported: n(98765), expected: n(99999) },
          byZone: {},
          shareByZone: {},
          note: null,
        },
      },
      drops: { ES: drops },
    };
    const { container } = mountAt("/incidencias", state as unknown as ReturnType<typeof stateWith>);
    const open = async (zone: string) => {
      const select = container.querySelector<HTMLSelectElement>(".incident-controls select");
      expect(select).not.toBeNull();
      fireEvent.change(select!, { target: { value: zone } });
      await waitFor(() =>
        expect(container.querySelector('[data-panel="brief"] h2')?.textContent).toBe(
          zone === "ES" ? "Spain" : "Portugal",
        ),
      );
      const block = (name: string) =>
        container.querySelector(`[data-panel="brief"] [data-block="${name}"]`)?.textContent ?? "";
      return block;
    };
    const es = await open("ES");
    expect(container.querySelector(".country-assessment")).toBeNull();
    for (const words of ["Electricity demand", "20,000 MW", "Usual level", "80 % of usual"])
      expect(es("power")).toContain(words);
    expect(es("network")).toContain("9 / 10");
    expect(es("network")).toContain("Silent · 1");
    expect(es("network")).not.toMatch(/98,765|99,999|Worldwide only/);
    for (const words of [
      "99.9 % of the time",
      "3 connection drops",
      "2 back within thirty minutes.",
      "Most at once: 2 at 09:00 UTC.",
    ])
      expect(es("connections")).toContain(words);
    for (const words of [
      "99.989 % of the year with supply",
      "59 minutes without supply and 1.26 interruptions per customer in 2018.",
      "Unplanned long interruptions, without exceptional events.",
    ])
      expect(es("history")).toContain(words);
    const dropChart = container.querySelector('[data-block="connections"] .mini-bars')!;
    expect(dropChart.querySelectorAll(".mini-bar")).toHaveLength(8);
    expect(dropChart.querySelector(".mini-bar-value")?.textContent).toBe("0");
    expect(dropChart.querySelector("g[tabindex]")?.getAttribute("aria-label")).toBe(
      "2026-12-03 02:00 UTC – 2026-12-03 03:00 UTC · 0 lost connections",
    );
    expect(dropChart).toHaveTextContent("09:00");
    // The figures of the detector are there, folded, and add no figure to the view.
    expect(container.querySelector("details.sheet-detail")?.hasAttribute("open")).toBe(false);
    expect(figuresInView(container)).toBeLessThanOrEqual(7);
    // A zone with no operator figure, no device counted and no drop says so in each block.
    const pt = await open("PT");
    expect(pt("power")).toContain("No demand in this check.");
    expect(pt("network")).toContain("No local device count is available.");
    expect(pt("network")).not.toMatch(/98,765|99,999|Worldwide only/);
    expect(pt("connections")).toContain(
      "No connection history is available for this country in this reading.",
    );
    expect(pt("history")).toContain("59 minutes".replace("59", "81"));
    expect(findForbiddenWords(container)).toEqual([]);
  });
});
