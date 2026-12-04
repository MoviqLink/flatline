// @vitest-environment jsdom
import committed from "../../../../validation/scoreboard.json?raw";
import catalogRaw from "../../../../catalog/index.json?raw";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readScoreboardFile, type CatalogIndex } from "@flatline/catalog-types";
import { CatalogProvider } from "../data/CatalogContext.js";
import { ScoreboardProvider } from "../data/ScoreboardContext.js";
import { Router } from "../router/Router.js";
import { ScoreboardPage } from "./ScoreboardPage.js";

afterEach(cleanup);

const raw = JSON.parse(committed) as {
  detector: {
    detector: {
      events: {
        event: string;
        confirmedDetected: boolean;
        delaySecondsToConfirmed: number | "not defined";
      }[];
    };
  };
  headline: {
    eventsTotal: { value: number };
    eventsDetectedAtConfirmed: { value: number };
    medianDelaySecondsToConfirmed: { value: number };
  };
};
const catalog = JSON.parse(catalogRaw) as CatalogIndex;

function page() {
  const reading = readScoreboardFile(raw);
  if (!reading.ok) throw new Error("rejected at " + reading.path);
  return render(
    <Router>
      <CatalogProvider state={{ status: "ready", value: catalog }}>
        <ScoreboardProvider state={{ status: "ready", value: reading.value }}>
          <ScoreboardPage />
        </ScoreboardProvider>
      </CatalogProvider>
    </Router>,
  );
}

describe("ScoreboardPage with the committed file", () => {
  it("shows all and only the recorded confirmations with their exact delays", () => {
    const { container } = page();
    const confirmed = raw.detector.detector.events.filter((row) => row.confirmedDetected);
    expect(confirmed).toHaveLength(raw.headline.eventsDetectedAtConfirmed.value);
    const cards = [...container.querySelectorAll(".accuracy-case")];
    expect(cards.map((card) => card.getAttribute("data-event"))).toEqual(
      confirmed.map((row) => row.event),
    );
    for (const [index, row] of confirmed.entries()) {
      const expected = catalog.events.find((event) => event.id === row.event);
      const card = cards[index];
      expect(card?.querySelector("h3")).toHaveTextContent(expected!.name);
      expect(card?.querySelector("a")).toBeNull();
      expect(card?.querySelector(".accuracy-delay")).toHaveAttribute(
        "data-delay-seconds",
        String(row.delaySecondsToConfirmed),
      );
      expect(card?.textContent).not.toContain("undetermined");
    }
    const summary = container.querySelector(".accuracy-summary");
    expect(summary).toHaveTextContent(
      confirmed.length + " of " + raw.headline.eventsTotal.value + " events confirmed",
    );
    expect(summary).not.toHaveTextContent("%");
    const iberia = container.querySelector('[data-event="iberia"] .accuracy-evidence');
    expect(iberia?.querySelector("time")).toHaveAttribute("datetime", "2025-04-28T10:35Z");
    expect(iberia).toHaveTextContent("Grid operator data");
    expect(iberia).toHaveTextContent("Internet signals (IODA)");
    expect(container.querySelector(".accuracy-summary")).toHaveTextContent("1 min 30 s");
  });

  it("distinguishes times before the reference, at it, and from an estimated reference", () => {
    const { container } = page();
    const delay = (id: string) =>
      container.querySelector('[data-event="' + id + '"] .accuracy-delay');
    expect(delay("ecuador")).toHaveTextContent("Detected 2 min before the outage");
    expect(delay("iberia")).toHaveTextContent("Detected 2 min after the outage");
    expect(delay("srilanka")).toHaveTextContent("Detected at the start of the outage");
    expect(delay("chequia")).toHaveTextContent("Estimated reference time");
  });

  it("ends the page with the four detection technologies", () => {
    const { container } = page();
    const methods = screen.getByRole("region", { name: "Inside the detector" });
    expect(container.querySelector(".scoreboard-page")?.lastElementChild).toBe(methods);
    expect(methods.querySelectorAll("h3")).toHaveLength(4);
    expect(screen.getByText("Kalman filter")).toBeTruthy();
    expect(screen.getByText("Wald sequential test (SPRT)")).toBeTruthy();
    expect(container.querySelector(".accuracy-audit")).toBeNull();
    expect(container.textContent).not.toContain("Control accounting");
  });
});
