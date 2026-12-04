// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ScoreboardFile } from "@flatline/catalog-types";
import { ScoreboardProvider } from "../data/ScoreboardContext.js";
import type { LoadState } from "../data/CatalogContext.js";
import { ScoreboardPage } from "./ScoreboardPage.js";

afterEach(cleanup);

function show(state: LoadState<ScoreboardFile>) {
  return render(
    <ScoreboardProvider state={state}>
      <ScoreboardPage />
    </ScoreboardProvider>,
  );
}

describe("ScoreboardPage", () => {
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
      const code = source
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "")
        .replace(/^.*\bfrom "[^"]+";$/gm, "");
      const literals = [...code.matchAll(/"([^"\n]*)"|`([^`\n]*)`/g)].map(
        (m) => m[1] ?? m[2] ?? "",
      );
      const withDigits = literals.filter((s) => /\d/.test(s));
      expect(withDigits, f).toEqual(f.endsWith("/words.ts") ? ["95 % upper bound"] : []);
    }
  });
});
