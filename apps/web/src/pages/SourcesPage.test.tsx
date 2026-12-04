// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import { LANGUAGE_KEY, LanguageProvider } from "../i18n/LanguageContext.js";
import { FetchProvider } from "../data/FetchContext.js";
import { NationalSourceCounts } from "./grid/NationalSourceCounts.js";
import { shownCredit } from "../copy/credit.js";
import { SourcesList, SourcesPage, ISC_NOTICE, NATURAL_EARTH_CREDIT } from "./SourcesPage.js";

const fixture = {
  witnesses: WITNESS_REGISTRY.map((e) => ({
    id: e.id,
    name: `Name of ${e.id}`,
    terms: `Terms of ${e.id}`,
    ownerUrl: `https://example.org/${e.id}`,
  })),
};
const okFetch = (body: unknown): typeof fetch =>
  (() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve(body) })) as unknown as typeof fetch;
const noFetch = (() => Promise.reject(new Error("missing"))) as unknown as typeof fetch;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem(LANGUAGE_KEY);
});

describe("SourcesPage", () => {
  it("renders one row per entry with the exact credit line and storage wording", async () => {
    const { container } = render(<SourcesPage fetchImpl={okFetch(fixture)} />);
    await screen.findByText("Name of ripe-atlas");
    expect(container.querySelectorAll("li[data-witness]")).toHaveLength(WITNESS_REGISTRY.length);
    for (const e of WITNESS_REGISTRY) {
      const row = container.querySelector(`li[data-witness="${e.id}"]`)!;
      expect(row.querySelector('[data-field="credit"]')?.textContent).toBe(
        shownCredit(e.creditLine),
      );
      expect(row.querySelector('[data-field="storage"]')?.textContent).toBe(
        e.storable ? "Stored here" : "Not stored here",
      );
      expect(row.querySelector("a")?.getAttribute("href")).toBe(`https://example.org/${e.id}`);
    }
  });

  it.each([
    {
      language: "en",
      iodaTerms: "The materials reviewed did not establish a licence to redistribute the data.",
      ripeTerms: "The terms restrict repackaging, compiling and redistributing",
      iodaSignal: "Tracks internet reachability",
      ripeSignal: "Counts the network blocks visible in BGP route collectors",
      result: "omits the original series",
      method: "Flatline leaves the cause open when the evidence is inconclusive.",
    },
    {
      language: "es",
      iodaTerms: "En los documentos revisados no consta una licencia para redistribuir los datos.",
      ripeTerms: "Restringen el reempaquetado, la compilación y la redistribución",
      iodaSignal: "Vigila la accesibilidad de internet",
      ripeSignal:
        "Cuenta por país los bloques de direcciones visibles en los colectores de rutas BGP",
      result: "omite sus series originales",
      method: "Cuando las señales no bastan, la causa queda sin determinar.",
    },
  ])(
    "separates measurements, published results and provider terms in $language",
    async (example) => {
      localStorage.setItem(LANGUAGE_KEY, example.language);
      const generated = {
        witnesses: fixture.witnesses.map((entry) => {
          if (entry.id === "ioda") {
            return {
              ...entry,
              name: "IODA",
              terms:
                "The API carries a Georgia Tech Research Corporation copyright notice. The materials reviewed did not establish a licence to redistribute the data. The API software licence covers the code.",
            };
          }
          if (entry.id === "ripestat") {
            return {
              ...entry,
              terms:
                "RIPEstat Service Terms and Conditions, art. 3. The terms restrict repackaging, compiling and redistributing the service and its data. They require notifying the RIPE NCC of research results and crediting the RIPE NCC and the data source when publishing those results. Commercial use requires written permission.",
            };
          }
          return entry;
        }),
      };
      const { container } = render(
        <LanguageProvider>
          <SourcesPage fetchImpl={okFetch(generated)} />
        </LanguageProvider>,
      );
      await screen.findByText("IODA");
      const ioda = within(container.querySelector<HTMLElement>("#ioda")!);
      const ripe = within(container.querySelector<HTMLElement>("#ripestat")!);
      fireEvent.click(ioda.getByText(/Terms of use|Condiciones de uso/));
      fireEvent.click(ripe.getByText(/Terms of use|Condiciones de uso/));
      expect(ioda.getByText(example.iodaSignal, { exact: false })).toBeVisible();
      expect(ioda.getByText(example.iodaTerms, { exact: false })).toBeVisible();
      expect(ripe.getByText(example.ripeSignal, { exact: false })).toBeVisible();
      expect(ripe.getByText(example.ripeTerms, { exact: false })).toBeVisible();
      expect(screen.getByText(example.result, { exact: false })).toBeVisible();
      expect(screen.getByText(example.method, { exact: false })).toBeVisible();
    },
  );

  it("prints the year a credit line asks for where the time of the figure is known", () => {
    const line = (id: string): string => WITNESS_REGISTRY.find((e) => e.id === id)!.creditLine;
    const at = Date.UTC(2026, 11, 3, 19, 25) / 1000;
    const elexon = line("elexon").replace(" <year>", "");
    expect(elexon).toMatch(/^Contains BMRS data .+ database right$/);
    expect(shownCredit(line("elexon"), at)).toBe(`${elexon} 2026`);
    expect(shownCredit(line("elexon"))).toBe(elexon);
    expect(shownCredit(line("rte"), at)).toBe("Source: RTE, ODRE.");
    for (const e of WITNESS_REGISTRY) expect(shownCredit(e.creditLine, at)).not.toMatch(/[<>]/);
  });

  it("shows the Natural Earth and ISC lines and no image", async () => {
    const { container } = render(<SourcesPage fetchImpl={okFetch(fixture)} />);
    expect(screen.getByRole("heading", { name: "Credits", level: 1 })).toBeVisible();
    expect(screen.getByText(NATURAL_EARTH_CREDIT)).toBeInTheDocument();
    expect(screen.getByText(/IANA Time Zone Database/)).toBeVisible();
    expect(screen.getByText(/Global Imagery Browse Services/)).toBeVisible();
    expect(screen.getByText(ISC_NOTICE)).toBeInTheDocument();
    const index = screen.getByRole("navigation", { name: "On this page" });
    for (const link of within(index).getAllByRole("link")) {
      expect(container.querySelector(link.getAttribute("href")!)).toBeInTheDocument();
    }
    expect(container.querySelector("img")).toBeNull();
    await waitFor(() => expect(screen.getByText("Name of ioda")).toBeInTheDocument());
  });

  it("shows national provider names in Credits and preserves the country metrics and dates", async () => {
    const national = {
      schemaVersion: 1,
      countryCode: "DE",
      researchedOn: "2026-12-03",
      sources: [
        {
          id: "network",
          name: "Example observatory",
          scope: { en: "National stations", es: "Estaciones nacionales" },
          counts: [
            {
              metric: { en: "Reported aerial receivers", es: "Receptores aéreos registrados" },
              value: 42,
            },
          ],
        },
      ],
      connectivity: [
        {
          id: "internet",
          metric: { en: "Observed network blocks", es: "Bloques de red observados" },
          value: 88,
          source: "Example connectivity provider",
          observedAt: "2025-04-28T10:40:00Z",
        },
      ],
    };
    const fetcher = vi.fn(async (url: string) =>
      Response.json(
        url.endsWith("index.json")
          ? { schemaVersion: 1, cutoffAt: 1796336265, countries: [{ countryCode: "DE" }] }
          : national,
      ),
    );
    const { container } = render(
      <FetchProvider fetchImpl={fetcher}>
        <SourcesPage fetchImpl={okFetch(fixture)} />
        <section id="dashboard-national">
          <NationalSourceCounts zone="DE" />
        </section>
      </FetchProvider>,
    );
    fireEvent.change(await screen.findByRole("combobox", { name: "Country" }), {
      target: { value: "DE" },
    });
    await screen.findByText("Example observatory", { exact: true });
    const credits = within(container.querySelector<HTMLElement>("#national-credits")!);
    expect(credits.getByText("Example observatory")).toBeInTheDocument();
    const dashboard = within(container.querySelector<HTMLElement>("#dashboard-national")!);
    expect(dashboard.getByText("Reported aerial receivers")).toBeInTheDocument();
    expect(dashboard.getByText("42")).toBeInTheDocument();
    expect(dashboard.getByText("Observed network blocks")).toBeInTheDocument();
    expect(dashboard.queryByText(/Example (observatory|connectivity provider)/)).toBeNull();
  });

  it("falls back to Terms not on record and logs ids when sources.json is missing", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { container } = render(<SourcesPage fetchImpl={noFetch} />);
    expect(container.querySelectorAll("li[data-witness]")).toHaveLength(WITNESS_REGISTRY.length);
    expect(screen.getAllByText("Terms not on record").length).toBeGreaterThanOrEqual(
      WITNESS_REGISTRY.length,
    );
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(WITNESS_REGISTRY.length));
    const first = WITNESS_REGISTRY[0]!.id;
    expect(spy.mock.calls.some((c) => String(c[0]).includes(first))).toBe(true);
  });

  it("shows the credit line of ree with no placeholder", async () => {
    const { container } = render(<SourcesPage fetchImpl={okFetch(fixture)} />);
    await screen.findByText("Name of ree");
    const credit = container.querySelector('li[data-witness="ree"] [data-field="credit"]');
    expect(credit?.textContent).not.toContain("<");
    expect(credit?.textContent?.endsWith("España.")).toBe(true);
  });

  it("logs nothing before the request for sources.json has ended", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let end: () => void = () => undefined;
    const slow = (() =>
      new Promise((resolve) => {
        end = () => resolve({ ok: false, json: () => Promise.resolve(null) });
      })) as unknown as typeof fetch;
    render(<SourcesPage fetchImpl={slow} />);
    await new Promise((r) => setTimeout(r, 10));
    expect(spy).not.toHaveBeenCalled();
    end();
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(WITNESS_REGISTRY.length));
  });

  it("shows the fallback for an entry without a credit line", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<SourcesList entries={[{ id: "x", creditLine: "" }]} sources={null} />);
    expect(screen.getAllByText("Terms not on record").length).toBeGreaterThan(0);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
