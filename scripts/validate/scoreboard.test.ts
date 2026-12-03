import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { figuresMissingFrom } from "./scoreboard-figures.ts";
import { baselineStatement } from "./calibration.ts";
import { adapterError, judge, notRun, outcomeOf } from "./compare.ts";
import { rateFigure } from "./control-accounting.ts";
import type { ControlWindow } from "./control-accounting.ts";
import { falseAlarmVerdict, calibrationSummary } from "./scoreboard-calibration.ts";
import { RETRIEVAL_RECORD as RETRIEVAL } from "./retrieval-record.ts";
import { buildScoreboard, renderJson, renderMarkdown, SCRIPT } from "./scoreboard.ts";
import { gateReport, makeDetector } from "./scoreboard-testkit.ts";
import type { EventLite } from "./scoreboard-testkit.ts";

type Ep = ControlWindow["episodes"][number];
const confirmedEp: Ep = {
  confirmed: true,
  kind: "electrical",
  blocks: ["a", "b"],
  firstConfirmedBin: 1,
};
const win = (zone: string, episodes: Ep[] = [], week: 0 | 1 = 0): ControlWindow => ({
  event: "ev0",
  week,
  zone,
  affectedInEvent: false,
  blocksWithData: 2,
  gridWitness: false,
  baselineKind: "same_day",
  episodes,
});
const events: EventLite[] = [
  { watch: true, confirmed: true, dWatch: 60, dConfirmed: 120, grid: true },
  { watch: true, confirmed: false, dWatch: 30, dConfirmed: "not defined" },
  { watch: true, confirmed: false, dWatch: -30, dConfirmed: "not defined" },
  { watch: false, confirmed: false, dWatch: "not defined", dConfirmed: "not defined" },
];
const gate = gateReport();
const build = (windows: ControlWindow[], ev = events) =>
  buildScoreboard(gate, "hash-1", RETRIEVAL, makeDetector(ev, windows));

describe("headline of a hand-built run", () => {
  const sb = build([
    win("FR"),
    win("DE", [confirmedEp]),
    win("SE", [{ ...confirmedEp, confirmed: false }]),
  ]);
  const h = sb.headline;

  it("counts the events at each level and takes medians with a negative delay kept", () => {
    expect(h.eventsTotal).toMatchObject({ value: 4, unit: "events", certainty: "measured" });
    expect(h.eventsDetectedAtWatch).toMatchObject({ value: 3 });
    expect(h.eventsDetectedAtConfirmed).toMatchObject({ value: 1 });
    expect(h.medianDelaySecondsToWatch).toMatchObject({ value: 30, unit: "seconds" });
    expect(h.medianDelaySecondsToConfirmed).toMatchObject({ value: 120 });
    expect(h.eventsWithGridWitness).toMatchObject({ value: gate.gridWitnessEvents.length });
  });

  it("writes not defined, never zero, when no event reached a level", () => {
    const none = build([win("FR")], [events[3] as EventLite]);
    expect(none.headline.medianDelaySecondsToWatch).toBe("not defined");
    expect(none.headline.medianDelaySecondsToConfirmed).toBe("not defined");
  });

  it("gives every rate its alarms, zone-hours and exact limit", () => {
    const r = h.falseAlarmsConfirmed;
    if (r === "not run") throw new Error("expected a figure");
    expect(r.alarms.value).toBe(1);
    expect(r.zoneHours.value).toBe(24);
    expect(r.rate.value).toBeCloseTo(1000 / 24, 9);
    expect(r.upperLimit95.value).toBeCloseTo((4.743864 / 24) * 1000, 3);
    expect(r.boundedNotVerified).toBe(true);
    expect(h.falseBlackoutAlarms).toMatchObject({ value: 1 });
  });

  it("prints the exact limit 2.996 / N, not zero, when no alarm was seen", () => {
    const quiet = build([win("FR"), win("DE")]).headline.falseAlarmsConfirmed;
    if (quiet === "not run") throw new Error("expected a figure");
    expect(quiet.isUpperBound).toBe(true);
    expect(quiet.rate.value).toBeCloseTo((2.995732 / 16) * 1000, 3);
    expect(quiet.rate.value).toBe(quiet.upperLimit95.value);
  });

  it("carries the calibration beside the factor and a sentence from the data", () => {
    expect(h.calibration).toMatchObject({
      factor: { value: 2 },
      zoneHours: { value: 160 },
      crossings: { value: 3 },
      baselineKinds: ["same_day"],
      baselineSentence: "Calibration and measurement both used the same-day baseline.",
    });
  });
});

describe("statements generated from the numbers", () => {
  it("says meets, does not meet or bounded but not verified", () => {
    expect(falseAlarmVerdict(rateFigure(0, 100_000), 10_000).verdict).toBe("meets");
    expect(falseAlarmVerdict(rateFigure(0, 16_592), 10_000).verdict).toBe(
      "bounded but not verified",
    );
    expect(falseAlarmVerdict(rateFigure(25, 16_592), 10_000).verdict).toBe("does not meet");
    expect(falseAlarmVerdict(rateFigure(0, 0), 10_000).verdict).toBe("not run");
    expect(falseAlarmVerdict(rateFigure(25, 16_592), 10_000).statement).toContain(
      "0.100 per 1,000",
    );
  });

  it("names the baselines when they differ and says both when they are the same", () => {
    expect(baselineStatement(["same_day"], ["same_day"])).toBe(
      "Calibration and measurement both used the same-day baseline.",
    );
    expect(baselineStatement(["same_day"], ["hour_of_week"])).toBe(
      "Calibration used the same-day baseline; measurement used the hour-of-week baseline.",
    );
    expect(baselineStatement(["same_day"], ["same_day", "hour_of_week"])).toContain(
      "hour-of-week and same-day",
    );
  });

  it("reports saturation when the level equals the highest the statistic can reach", () => {
    const d = makeDetector(events, []);
    expect(calibrationSummary(d)).toMatchObject({ maxReachable: 20, level: 20, saturated: true });
    const lower = { ...d, calibration: { ...d.calibration, maxBlocksWithData: 3 } };
    expect(calibrationSummary(lower)).toMatchObject({ maxReachable: 30, saturated: false });
  });
});

describe("the exit code and status carried into the files", () => {
  const flags = { requiredMissing: [] as string[], structural: [] as string[] };
  const cases = [
    ["pass", 0, [judge("a", 1, 1, "exact")]],
    ["partial", 0, [judge("a", 1, 1, "exact"), notRun("b", 1, "exact", ["fixtures/x.json"])]],
    ["fail", 1, [judge("a", 1, 2, "exact")]],
    ["fail", 2, [adapterError("a", 1, "exact", "fixtures/x.json", "unreadable")]],
  ] as const;
  it.each(cases)("%s with exit code %s", (result, exitCode, comparisons) => {
    const report = { ...gate, outcome: outcomeOf(comparisons, flags) };
    const sb = buildScoreboard(report, "hash-1", RETRIEVAL);
    expect(sb.result).toBe(result);
    expect(sb.exitCode).toBe(exitCode);
    expect(sb.headline.gateStatus).toBe(result);
    expect(sb.headline.eventsTotal).toBe("not run");
    expect(renderMarkdown(sb)).toContain(
      `Overall result: **${result}** (exit code ${String(exitCode)})`,
    );
  });
});

describe("the two files", () => {
  const sb = build([win("FR"), win("DE", [confirmedEp])]);
  const json = renderJson(sb);
  const md = renderMarkdown(sb);

  it("start with the script, the input files and the settings hash", () => {
    const parsed = JSON.parse(json) as typeof sb;
    expect(Object.keys(parsed).slice(0, 4)).toEqual([
      "generatedBy",
      "settingsHash",
      "result",
      "headline",
    ]);
    expect(parsed.generatedBy.script).toBe(SCRIPT);
    expect(parsed.generatedBy.inputs).toContain("reference/expected.json");
    expect(md.split("\n")[0]).toContain(SCRIPT);
    expect(md).toContain("`reference/`");
    expect(md).toContain("expected.json");
    expect(md).toContain("`hash-1`");
  });

  it("number the sections in order and state the hand measurements note", () => {
    const heads = md.split("\n").filter((l) => /^## \d+\. /.test(l));
    expect(heads.map((l) => Number(/^## (\d+)\./.exec(l)?.[1]))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(md).toContain("hand measurements with different bins");
  });

  it("carry no payload key and no long run of numbers", () => {
    for (const key of ["values", "timeline", "datasource", "stats", "series"]) {
      expect(json).not.toContain(`"${key}":`);
    }
    expect(json).not.toMatch(/\[\s*(-?\d+(\.\d+)?,\s*){30}/);
  });
});

describe("the committed files, when `npm run validate` has written them", () => {
  const read = (name: string): string | null => {
    const url = new URL(`../../validation/${name}`, import.meta.url);
    return existsSync(url) ? readFileSync(url, "utf8") : null;
  };
  const json = read("scoreboard.json");
  const md = read("SCOREBOARD.md");

  it.skipIf(json === null || md === null)("carry the same numbers", () => {
    expect(figuresMissingFrom(md ?? "", json ?? "{}")).toEqual([]);
  });

  it.skipIf(json === null || md === null)("hold no IODA or RIPEstat payload or series", () => {
    const parsed = JSON.parse(json ?? "{}") as { headline: Record<string, unknown> };
    expect(parsed.headline).toHaveProperty("gateStatus");
    for (const key of ["values", "timeline", "datasource", "stats", "series"]) {
      expect(json).not.toContain(`"${key}":`);
    }
    expect(json).not.toMatch(/\[\s*(-?\d+(\.\d+)?,\s*){30}/);
    expect(md).not.toMatch(/(-?\d+(\.\d+)?, ){30}/);
  });

  it.skipIf(json === null || md === null)("state a baseline sentence that matches the data", () => {
    const parsed = JSON.parse(json ?? "{}") as {
      headline: { calibration: { baselineSentence: string } };
      detector: { byBaselineKind: { baselineKind: string }[] };
    };
    const kinds = new Set(parsed.detector.byBaselineKind.map((b) => b.baselineKind));
    const sentence = parsed.headline.calibration.baselineSentence;
    if (kinds.size === 1) expect(sentence).toMatch(/^Calibration and measurement both used/);
    expect(md).toContain(sentence);
  });
});
