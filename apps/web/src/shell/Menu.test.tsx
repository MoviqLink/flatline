import { LANGUAGE_KEY } from "../i18n/LanguageContext.js";
import { localNumeral, missingTranslations, translator } from "../i18n/translate.js";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { matchRoute, redirectFor } from "../router/match-route.js";
import { mountAt, stateWith } from "../test-support/live-state.js";

afterEach(cleanup);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));
const menuButton = () => screen.getByRole("button", { name: "Menu" });

describe("menu", () => {
  it("opens from the button, marks the current page, traps focus and closes with Escape", async () => {
    mountAt("/grid", null);
    await settle();
    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(menuButton());
    expect(menuButton()).toHaveAttribute("aria-expanded", "true");
    const nav = screen.getByRole("navigation", { name: "Sections" });
    const current = nav.querySelector('[aria-current="page"]');
    expect(current?.getAttribute("href")).toBe("/grid");
    const links = Array.from(nav.querySelectorAll<HTMLElement>("a"));
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/",
      "/incidencias",
      "/grid",
      "/devices",
      "/monitor",
      "/history",
      "/scoreboard",
      "/radio",
      "/agents",
      "/lite/",
    ]);
    expect(
      [...nav.querySelectorAll("ul")].map((group) => group.querySelectorAll("a").length),
    ).toEqual([4, 3, 3]);
    expect(document.activeElement).toBe(links[0]);
    const user = userEvent.setup();
    links[links.length - 1]?.focus();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close menu" }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(links[links.length - 1]);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(menuButton());
  });

  it("closes on a click outside and on a choice", async () => {
    mountAt("/", null);
    await settle();
    fireEvent.click(menuButton());
    fireEvent.click(screen.getByTestId("menu-backdrop"));
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
    fireEvent.click(menuButton());
    fireEvent.click(
      screen
        .getByRole("navigation", { name: "Sections" })
        .querySelector('a[href="/scoreboard"]') as HTMLElement,
    );
    expect(window.location.pathname).toBe("/scoreboard");
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
  });
});

describe("status pill", () => {
  const pill = () => document.querySelector(".status-pill")?.textContent;
  it.each([
    [["none", "none"], "Grid stable"],
    [["watch", "watch", "none"], "2 ON WATCH"],
    [["confirmed", "watch"], "1 CONFIRMED"],
  ] as const)("reads %j as %s", async (levels, text) => {
    mountAt("/grid", stateWith(levels));
    await waitFor(() => expect(pill()).toBe(text));
    expect(document.querySelector(".top-age")?.textContent).toMatch(/^Updated /);
  });
  it("says NOT LIVE with no reading, and shows no age", async () => {
    mountAt("/grid", null);
    await settle();
    expect(pill()).toBe("NOT LIVE");
    expect(document.querySelector(".top-age")).toBeNull();
  });
  it("says READING STALE for an old reading", async () => {
    const old = stateWith(["confirmed"]);
    const s = { ...old, reading: { ...old.reading, generatedAt: "2020-01-01T00:00:00Z" } };
    mountAt("/grid", s);
    await waitFor(() => expect(pill()).toBe("Update pending"));
  });
});

describe("old addresses", () => {
  // Property 13: Old addresses
  it("lead /replay and /replay/<id> to /history", async () => {
    expect(redirectFor("/replay")).toBe("/history");
    expect(redirectFor("/replay/iberia")).toBe("/history/iberia");
    expect(redirectFor("/history")).toBeNull();
    expect(matchRoute("/replay/iberia", null)).toEqual({ page: "theatre", eventId: "iberia" });
    mountAt("/replay/iberia-test?cinema=1", null);
    await settle();
    expect(window.location.pathname).toBe("/history/iberia-test");
    expect(window.location.search).toBe("?cinema=1");
  });
});

describe("English and Spanish", () => {
  afterEach(() => {
    window.localStorage.removeItem(LANGUAGE_KEY);
    document.documentElement.lang = "en";
  });

  it("uses English by default, switches to Spanish and keeps it across pages and remounts", async () => {
    const current = stateWith(["none", "none"]);
    const first = mountAt("/grid", current);
    const select = screen.getByRole("combobox", { name: "Language" });
    expect(select).toHaveValue("en");
    expect(document.title).toBe("Power grid · Flatline");

    const user = userEvent.setup();
    await user.selectOptions(select, "es");
    expect(screen.getByRole("heading", { name: "Red eléctrica", level: 1 })).toBeVisible();
    expect(document.title).toBe("Red eléctrica · Flatline");
    expect(document.documentElement.lang).toBe("es");
    expect(await screen.findByText("Red estable")).toBeInTheDocument();
    expect(document.querySelector(".top-age")).toHaveTextContent("Último dato: 10:00 UTC");

    await user.click(screen.getByRole("button", { name: "Menú" }));
    const navigation = within(screen.getByRole("navigation", { name: "Secciones" }));
    expect(navigation.getByRole("link", { name: "Inicio" })).toHaveAttribute("href", "/");
    expect(navigation.getByRole("link", { name: "Incidencias" })).toHaveAttribute(
      "href",
      "/incidencias",
    );
    expect(navigation.getByRole("link", { name: "Red eléctrica" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(navigation.getByRole("link", { name: "Versión de texto" })).toHaveAttribute(
      "hreflang",
      "es",
    );
    await user.click(navigation.getByRole("link", { name: "Apagones históricos" }));
    expect(screen.getByRole("heading", { name: "Historial de apagones", level: 1 })).toBeVisible();

    first.unmount();
    const second = mountAt("/history/iberia-test", current);
    expect(screen.getByRole("combobox", { name: "Idioma" })).toHaveValue("es");
    expect(document.title).toBe("Repetición · Flatline");
    expect(screen.getByText("Repetición histórica")).toBeInTheDocument();
    expect(document.querySelector(".top-age")).toBeNull();
    expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe("es");
    await user.selectOptions(screen.getByRole("combobox", { name: "Idioma" }), "en");
    expect(document.title).toBe("Replay · Flatline");
    expect(document.documentElement.lang).toBe("en");
    second.unmount();
  });

  it("localizes dynamic numbers and keeps a record of untranslated fallback copy", () => {
    const t = translator("es");
    expect(t("{count} ON WATCH", { count: 40_026 })).toBe("40.026 EN VIGILANCIA");
    expect(localNumeral("es", "99.5")).toBe("99,5");
    expect(localNumeral("es", "40,026.45")).toBe("40.026,45");
    expect(t("Untranslated example {count}", { count: 1 })).toBe("Untranslated example 1");
    expect(missingTranslations()).toContain("Untranslated example {count}");
  });
});
