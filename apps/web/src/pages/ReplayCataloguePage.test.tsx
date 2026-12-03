import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import type { CatalogIndex } from "@flatline/catalog-types";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CatalogProvider, type LoadState } from "../data/CatalogContext.js";
import { CATALOGUE_UNAVAILABLE, NO_REPLAY_BUILT, SIMULATION_LABEL } from "../copy/copy.js";
import { findForbiddenWords } from "../copy/word-rule.js";
import { Router, useRouter } from "../router/Router.js";
import { testCatalog } from "../test-support/test-catalog.js";
import { ReplayCataloguePage } from "./ReplayCataloguePage.js";

beforeEach(() => window.history.replaceState(null, "", "/replay"));
afterEach(cleanup);

function Path(): ReactElement {
  return <span data-testid="path">{useRouter().pathname}</span>;
}

function view(state: LoadState<CatalogIndex>): ReturnType<typeof render> {
  return render(
    <Router>
      <CatalogProvider state={state}>
        <ReplayCataloguePage />
        <Path />
      </CatalogProvider>
    </Router>,
  );
}

describe("ReplayCataloguePage", () => {
  it("shows one row per entry with UTC and the first zone's local time", () => {
    const { container } = view({ status: "ready", value: testCatalog });
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain("10:33 UTC (12:33 Europe/Madrid)");
    expect(rows[0]!.textContent).toContain("ES, PT");
    expect(rows[0]!.textContent).toContain("reference");
    expect(rows[0]!.textContent).not.toContain(SIMULATION_LABEL);
    expect(rows[1]!.textContent).toContain(SIMULATION_LABEL);
    expect(container.textContent).not.toMatch(/\b\d+ (replays|events)\b/i);
    expect(findForbiddenWords(container)).toEqual([]);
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
