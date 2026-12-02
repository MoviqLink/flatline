// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ScoreboardFile, ScoreboardFact } from "@flatline/catalog-types";
import { ScoreboardProvider } from "../data/ScoreboardContext.js";
import type { LoadState } from "../data/CatalogContext.js";
import type { FetchLike } from "../data/loaders.js";
import { testScoreboard } from "../test-support/test-scoreboard.js";
import { ScoreboardPage } from "./ScoreboardPage.js";

afterEach(cleanup);

const json = (body: unknown, ok = true): Response =>
  ({ ok, status: ok ? 200 : 404, json: async () => body }) as Response;
const noMethod: FetchLike = async () => json({}, false);
const withMethod: FetchLike = async () =>
  json({ available: true, paragraphs: ["First paragraph.", "Second paragraph."] });

function show(state: LoadState<ScoreboardFile>, fetchImpl: FetchLike = noMethod) {
  return render(
    <ScoreboardProvider state={state}>
      <ScoreboardPage fetchImpl={fetchImpl} />
    </ScoreboardProvider>,
  );
}
const ready = (value: ScoreboardFile): LoadState<ScoreboardFile> => ({ status: "ready", value });

const bounded: ScoreboardFact = {
  value: 0.02,
  unit: "alarms per 1,000 zone-hours",
  sourceId: ["test-data"],
  observedAt: "2025-12-02T10:33:00Z",
  retrievedAt: "2025-12-02T10:33:00Z",
  certainty: "inferred",
  boundedNotVerified: true,
};

describe("ScoreboardPage", () => {
  it("shows the headline in file order with Figure parts, flags, gate and hash", () => {
    const { container } = show(ready(testScoreboard));
    const fields = [...container.querySelectorAll("[data-field]")].map((e) =>
      e.getAttribute("data-field"),
    );
    expect(fields).toEqual(Object.keys(testScoreboard.headline));
    const rate = container.querySelector('[data-field="falseAlarmRate"]')!;
    expect(rate.textContent).toContain("95 % upper bound");
    expect(rate.textContent).toContain("reference");
    expect(rate.textContent).toContain("alarms per 1,000 zone-hours");
    expect(rate.textContent).toContain("UTC");
    expect(rate.textContent).toContain("Control zone-hours");
    expect(rate.textContent).toContain("800");
    expect(container.textContent).toContain("Gate status");
    expect(container.textContent).toContain("Settings hash");
  });

  it("renders certainty from the file, not from the page", () => {
    const file = {
      ...testScoreboard,
      headline: { ...testScoreboard.headline, falseAlarmRate: bounded },
    };
    const { container } = show(ready(file));
    const rate = container.querySelector('[data-field="falseAlarmRate"]')!;
    expect(rate.textContent).toContain("inferred");
    expect(rate.textContent).toContain("bounded but not verified");
    expect(rate.textContent).not.toContain("95 % upper bound");
  });

  it("shows not run and not defined as written, never as a zero", () => {
    const { container } = show(ready(testScoreboard));
    expect(container.querySelector('[data-field="medianDelay"]')!.textContent).toBe(
      "Median delay" + "not defined",
    );
    expect(container.querySelector('[data-field="ablation"]')!.textContent).toBe(
      "Ablation" + "not run",
    );
  });

  it("renders detection, ablation and control accounting, then method, link and credits", async () => {
    const file: ScoreboardFile = {
      ...testScoreboard,
      detection: {
        rows: [
          {
            setting: "alpha",
            detected: { ...bounded, boundedNotVerified: false },
            delay: "not defined",
          },
        ],
        ablation: [{ piece: "beta", change: "not run" }],
      },
    };
    const { container } = show(ready(file), withMethod);
    expect(screen.getAllByRole("table")).toHaveLength(2);
    expect(container.textContent).toContain("alpha");
    expect(container.textContent).toContain("beta");
    expect(screen.getByText("Control accounting")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Second paragraph.")).toBeTruthy());
    expect(screen.getByRole("link", { name: /METHOD\.md/ }).getAttribute("href")).toBe(
      "docs/METHOD.md",
    );
    expect(screen.getByText("Data: RIPE Atlas (RIPE NCC)")).toBeTruthy();
  });

  it("records the method as not available and keeps the link", async () => {
    show(ready(testScoreboard));
    await waitFor(() =>
      expect(screen.getByText("The method text is not available yet")).toBeTruthy(),
    );
    expect(screen.getByRole("link", { name: /METHOD\.md/ })).toBeTruthy();
    expect(screen.queryByText("First paragraph.")).toBeNull();
  });

  it("says plainly that no scoreboard has been built when the file is missing", () => {
    const { container } = show({ status: "missing", reason: "x" });
    expect(container.textContent).toContain("No scoreboard has been built yet");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector("[data-figure]")).toBeNull();
  });

  it("shows a distinct state with the reason when the file is invalid", () => {
    const { container } = show({
      status: "invalid",
      reason: "validation/scoreboard.json: invalid field headline",
    });
    expect(container.textContent).toContain("Scoreboard not built");
    expect(container.textContent).toContain("invalid field headline");
    expect(container.textContent).not.toContain("No scoreboard has been built yet");
    expect(container.querySelector("[data-figure]")).toBeNull();
  });
});

describe("scoreboard sources", () => {
  const sources = import.meta.glob<string>("../scoreboard/*.{ts,tsx}", {
    query: "?raw",
    import: "default",
    eager: true,
  });

  it("hold no digit literal in copy, but the prescribed upper-bound label", () => {
    expect(Object.keys(sources).length).toBeGreaterThanOrEqual(5);
    for (const [f, source] of Object.entries(sources)) {
      const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      const literals = [...code.matchAll(/"([^"\n]*)"|`([^`\n]*)`/g)].map(
        (m) => m[1] ?? m[2] ?? "",
      );
      const withDigits = literals.filter((s) => /\d/.test(s));
      expect(withDigits, f).toEqual(f.endsWith("/words.ts") ? ["95 % upper bound"] : []);
    }
  });
});
