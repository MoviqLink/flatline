// @vitest-environment jsdom
import committed from "../../../../validation/scoreboard.json?raw";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readScoreboardFile } from "@flatline/catalog-types";
import { ScoreboardProvider } from "../data/ScoreboardContext.js";
import type { FetchLike } from "../data/loaders.js";
import { ScoreboardPage } from "./ScoreboardPage.js";

afterEach(cleanup);

const raw = JSON.parse(committed) as {
  detector: { detector: { events: { event: string; zones: { highestLevel: string }[] }[] } };
  falseAlarmVerdict: { statement: string };
};
const noMethod: FetchLike = async () =>
  ({ ok: false, status: 404, json: async () => ({}) }) as Response;

function page() {
  const r = readScoreboardFile(raw);
  if (!r.ok) throw new Error(`rejected at ${r.path}`);
  return render(
    <ScoreboardProvider state={{ status: "ready", value: r.value }}>
      <ScoreboardPage fetchImpl={noMethod} />
    </ScoreboardProvider>,
  );
}

const level = (e: (typeof raw.detector.detector.events)[number]): string =>
  e.zones.map((z) => z.highestLevel).includes("confirmed")
    ? "confirmed"
    : e.zones.map((z) => z.highestLevel).includes("watch")
      ? "watch"
      : "none";

describe("ScoreboardPage with the committed file", () => {
  it("shows the confirmed count, the missed events by name and the verdict as written", () => {
    const { container } = page();
    const events = raw.detector.detector.events;
    const confirmed = events.filter((e) => level(e) === "confirmed");
    const rows = container.querySelectorAll("tr[data-event]");
    expect(rows).toHaveLength(events.length);
    const confirmedRows = [...rows].filter((r) => r.children[2]?.textContent === "confirmed");
    expect(confirmedRows).toHaveLength(confirmed.length);
    const missed = [...container.querySelectorAll("[data-missed]")].map((e) =>
      e.getAttribute("data-missed"),
    );
    expect(missed).toEqual(
      events
        .filter((e) => level(e) === "none")
        .map((e) => e.event)
        .concat(events.filter((e) => level(e) === "watch").map((e) => e.event))
        .sort(
          (a, b) => events.findIndex((e) => e.event === a) - events.findIndex((e) => e.event === b),
        ),
    );
    expect(missed).toEqual(expect.arrayContaining(["puertorico", "bangladesh"]));
    expect(container.textContent).toContain(raw.falseAlarmVerdict.statement);
  });

  it("shows a missed delay as absent text, never as a zero", () => {
    const { container } = page();
    const row = container.querySelector("tr[data-event=puertorico]")!;
    expect(row.children[3]?.textContent).toBe("not defined");
    expect(container.textContent).toContain("Ablation");
    expect(container.textContent).toContain("Control accounting");
  });
});
