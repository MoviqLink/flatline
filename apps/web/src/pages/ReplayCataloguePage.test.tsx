import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import type { CatalogIndex, ScoreboardFile } from "@flatline/catalog-types";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CatalogProvider, type LoadState } from "../data/CatalogContext.js";
import { ScoreboardProvider } from "../data/ScoreboardContext.js";
import { CATALOGUE_UNAVAILABLE, NO_REPLAY_BUILT } from "../copy/copy.js";
import { findForbiddenWords } from "../copy/word-rule.js";
import { Router, useRouter } from "../router/Router.js";
import { testCatalog } from "../test-support/test-catalog.js";
import { testScoreboard } from "../test-support/test-scoreboard.js";
import { ReplayCataloguePage } from "./ReplayCataloguePage.js";

beforeEach(() => window.history.replaceState(null, "", "/replay"));
afterEach(cleanup);

function Path(): ReactElement {
  return <span data-testid="path">{useRouter().pathname}</span>;
}

function view(
  state: LoadState<CatalogIndex>,
  rows: ScoreboardFile["detection"]["rows"] = [
    { event: "iberia-test", zones: [{ highestLevel: "confirmed", peakFusedDarkShare: 0.99 }] },
    { event: "iberia-test-simulation", zones: [{ highestLevel: "confirmed" }] },
  ],
): ReturnType<typeof render> {
  const board = { ...testScoreboard, detection: { ...testScoreboard.detection, rows } };
  return render(
    <Router>
      <CatalogProvider state={state}>
        <ScoreboardProvider state={{ status: "ready", value: board }}>
          <ReplayCataloguePage />
          <Path />
        </ScoreboardProvider>
      </CatalogProvider>
    </Router>,
  );
}

describe("ReplayCataloguePage", () => {
  it("shows confirmed recorded events with a concise time, peak and replay action", () => {
    const { container } = view({ status: "ready", value: testCatalog });
    const cards = screen.getAllByRole("listitem");
    expect(cards).toHaveLength(1);
    expect(cards[0]).toHaveTextContent("10:33 UTC");
    expect(cards[0]).toHaveTextContent("99 %");
    expect(cards[0]).toHaveTextContent("Replay blackout");
    expect(screen.queryByRole("navigation", { name: "Replay pages" })).toBeNull();
    expect(findForbiddenWords(container)).toEqual([]);
  });

  it("paginates six confirmed recordings, then four, and skips other results", async () => {
    const base = testCatalog.events[0]!;
    const confirmed = Array.from({ length: 10 }, (_, i) => ({
      ...base,
      id: "blackout-" + (i + 1),
    }));
    const rows = [
      ...confirmed.map(({ id }) => ({ event: id, zones: [{ highestLevel: "confirmed" }] })),
      { event: "watch-test", zones: [{ highestLevel: "watch" }] },
      { event: "missed-test", zones: [{ highestLevel: "none" }] },
    ];
    view(
      {
        status: "ready",
        value: {
          ...testCatalog,
          events: [...confirmed, { ...base, id: "watch-test" }, { ...base, id: "missed-test" }],
        },
      },
      rows,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    await userEvent.click(screen.getByRole("link", { name: "Next page" }));
    expect(window.location.search).toBe("?pagina=2");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByRole("link", { name: "Replay page 2" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    await userEvent.click(screen.getByRole("link", { name: "Replay page 1" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
  });

  it("opens the replay when a row is activated", async () => {
    view({ status: "ready", value: testCatalog });
    await act(async () => {
      await userEvent.click(screen.getAllByRole("link")[0]!);
    });
    expect(screen.getByTestId("path").textContent).toBe("/history/iberia-test");
  });

  it("says plainly that no replay is built for an empty or missing catalogue", () => {
    view({ status: "ready", value: { ...testCatalog, events: [] } });
    expect(screen.getByText(NO_REPLAY_BUILT)).toBeInTheDocument();
    cleanup();
    view({ status: "missing", reason: "catalog/index.json not found" });
    expect(screen.getByText(NO_REPLAY_BUILT)).toBeInTheDocument();
  });

  it("shows the failure text with the reason", () => {
    view({ status: "invalid", reason: "events[0].name" });
    expect(screen.getByText(`${CATALOGUE_UNAVAILABLE}: events[0].name`)).toBeInTheDocument();
  });
});
