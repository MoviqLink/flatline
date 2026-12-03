// @vitest-environment jsdom
import committed from "../../../../validation/scoreboard.json?raw";
import catalogRaw from "../../../../catalog/index.json?raw";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readScoreboardFile } from "@flatline/catalog-types";
import type { CatalogIndex } from "@flatline/catalog-types";
import { CatalogProvider } from "../data/CatalogContext.js";
import { ScoreboardProvider } from "../data/ScoreboardContext.js";
import type { FetchLike } from "../data/loaders.js";
import { evidenceWords } from "../scoreboard/words.js";
import { ScoreboardPage } from "./ScoreboardPage.js";

afterEach(cleanup);

const raw = JSON.parse(committed) as {
  detector: { detector: { events: { event: string; zones: { highestLevel: string }[] }[] } };
  falseAlarmVerdict: { statement: string };
};
const catalog = JSON.parse(catalogRaw) as CatalogIndex;
const noMethod: FetchLike = async () =>
  ({ ok: false, status: 404, json: async () => ({}) }) as Response;

function page() {
  const r = readScoreboardFile(raw);
  if (!r.ok) throw new Error(`rejected at ${r.path}`);
  return render(
    <CatalogProvider state={{ status: "ready", value: catalog }}>
      <ScoreboardProvider state={{ status: "ready", value: r.value }}>
        <ScoreboardPage fetchImpl={noMethod} />
      </ScoreboardProvider>
    </CatalogProvider>,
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
    // Each one says what the detector had to go on, in the words built from its own row.
    for (const item of container.querySelectorAll("[data-missed]")) {
      const row = events.find((e) => e.event === item.getAttribute("data-missed"));
      expect(row).toBeDefined();
      const words = evidenceWords(row as unknown as Parameters<typeof evidenceWords>[0]);
      expect(words).toMatch(/internet probes? there, no grid figure\./);
      expect(item.textContent).toContain(words);
    }
    expect(container.textContent).toContain(raw.falseAlarmVerdict.statement);
  });

  it("shows a missed delay as absent text, never as a zero", () => {
    const { container } = page();
    const row = container.querySelector("tr[data-event=puertorico]")!;
    expect(row.children[3]?.textContent).toBe("Not detected");
    expect(container.textContent).toContain("Ablation");
    expect(container.textContent).toContain("Control accounting");
  });

  it("shows the name of each event, keeps the id in data-event and writes delays without a sign", () => {
    const { container } = page();
    for (const e of catalog.events) {
      const row = container.querySelector(`tr[data-event="${e.id}"]`);
      if (row === null) continue;
      expect(row.children[0]?.textContent).toBe(e.name);
      for (const cell of row.querySelectorAll("td")) expect(cell.textContent).not.toBe(e.id);
    }
    const iberia = container.querySelector("tr[data-event=iberia]") as Element;
    expect(iberia.children[0]?.textContent).toBe("Iberian Peninsula, 28 April 2025");
    for (const cell of container.querySelectorAll("tr[data-event] td")) {
      expect(cell.textContent).not.toMatch(/^-/);
    }
  });

  it("joins the false-alarm figures of the headline in one sentence", () => {
    const { container } = page();
    const text = container.querySelector("[data-accuracy=false-alarms]")?.textContent ?? "";
    const h = (
      JSON.parse(committed) as {
        headline: Record<string, { alarms?: { value: number }; value?: number }>;
      }
    ).headline;
    expect(text).toContain(`${String(h["falseAlarmsWatch"]?.alarms?.value)} watches`);
    expect(text).toContain(`${String(h["falseAlarmsConfirmed"]?.alarms?.value)} confirmed alarms`);
    expect(text).toContain(`${String(h["controlZoneHours"]?.value)} zone-hours`);
    expect(text).toContain("None of them was called a power blackout.");
  });
});
