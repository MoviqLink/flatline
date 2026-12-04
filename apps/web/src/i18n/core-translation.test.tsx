import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountAt, stateWith } from "../test-support/live-state.js";
import { LANGUAGE_KEY } from "./LanguageContext.js";
import { translator } from "./translate.js";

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
