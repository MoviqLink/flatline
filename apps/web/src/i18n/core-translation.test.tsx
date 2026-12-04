import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountAt, stateWith } from "../test-support/live-state.js";
import { LANGUAGE_KEY } from "./LanguageContext.js";
import { localNumeral, missingTranslations, translator } from "./translate.js";

vi.mock("../map/Map.js", () => ({ default: () => <div data-testid="fake-map" /> }));
vi.mock("../pages/devices/CountryAtlas.js", () => ({ default: () => <div /> }));
vi.mock("../pages/devices/WorldDeviceAtlas.js", () => ({ default: () => <div /> }));

afterEach(() => {
  cleanup();
  window.localStorage.removeItem(LANGUAGE_KEY);
});

describe("core routes", () => {
  it.each([
    ["/", "Señales tempranas de la red eléctrica", "Early signals from the power grid"],
    ["/incidencias", "Red eléctrica mundial", "World power grid"],
    ["/grid", "Red eléctrica", "Power grid"],
    ["/grid/ES", "España", "Spain"],
    ["/grid/DE", "Alemania", "Germany"],
    ["/grid/GB", "Reino Unido", "United Kingdom"],
    ["/devices", "Dispositivos conectados", "Connected devices"],
    ["/history", "Historial de apagones", "Blackout history"],
    ["/scoreboard", "Precisión", "Accuracy"],
    ["/satelite", "Observatorio nocturno", "Night observatory"],
    ["/radio", "Radio y redes malladas", "Radio and mesh"],
    ["/agents", "Para agentes", "For agents"],
  ])("%s switches between Spanish and English", async (path, spanish, english) => {
    window.localStorage.setItem(LANGUAGE_KEY, "es");
    mountAt(path, stateWith(["confirmed", "watch", "none", "no_reading"]));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: spanish, level: 1 })).toBeVisible(),
    );
    await act(async () =>
      fireEvent.change(screen.getByRole("combobox", { name: "Idioma" }), {
        target: { value: "en" },
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: english, level: 1 })).toBeVisible(),
    );
    await waitFor(() => expect(document.documentElement.lang).toBe("en"));
  });

  it.each([
    ["Fossil brown coal / lignite", "Lignito"],
    ["Fossil coal-derived gas", "Gas de carbón"],
    ["Fossil gas", "Gas fósil"],
    ["Fossil hard coal", "Hulla"],
    ["Fossil oil", "Petróleo"],
    ["Fossil oil shale", "Esquisto bituminoso"],
    ["Fossil peat", "Turba"],
    ["Marine", "Energía marina"],
  ])("localizes the published generation fuel %s", (source, spanish) => {
    expect(translator("en")(source)).toBe(source);
    expect(translator("es")(source)).toBe(spanish);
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
