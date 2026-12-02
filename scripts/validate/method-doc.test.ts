import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  assumptionBullets,
  citations,
  powerWordsInNonElectricalSentences,
  proseWithoutCode,
  resolvePath,
  scoreboardNumbers,
  settingKindRows,
  typedScoreboardNumbers,
  type Json,
} from "./method-doc-check.ts";

// Requirements 29, 33.2 and 35: docs/METHOD.md is prose that cites generated figures by file and
// field. It types no number that the scoreboard computes, and it uses the words for a power
// failure only for the electrical kind.

const root = (p: string): string => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const read = (p: string): string => readFileSync(root(p), "utf8");
const readJson = (p: string): Json => JSON.parse(read(p)) as Json;

const doc = read("docs/METHOD.md");
const scoreboard = readJson("validation/scoreboard.json");
const settingsPath = "packages/engine/src/settings/detector-settings.json";
const settingsFile = readJson(settingsPath) as {
  assumptions: string[];
  settings: Record<string, { kind: string }>;
};

describe("docs/METHOD.md", () => {
  it("types no number that the scoreboard computes", () => {
    // The one literal that the document may type is the value of routesIntactThreshold, a setting
    // that the task requires the text to state. A scoreboard ratio happens to round to it.
    const threshold = (
      settingsFile.settings["routesIntactThreshold"] as unknown as { value: number }
    ).value;
    expect(threshold.toFixed(2)).toBe("0.90");
    expect(typedScoreboardNumbers(doc, scoreboard, [threshold.toFixed(2)])).toEqual([]);
  });

  it("uses no word for a power failure in a sentence about another kind", () => {
    expect(powerWordsInNonElectricalSentences(doc)).toEqual([]);
  });

  it("cites only fields that exist in the file it names", () => {
    const cited = citations(doc);
    expect(cited.length).toBeGreaterThan(0);
    const missing = cited
      .filter((c) => !resolvePath(readJson(c.file), c.path))
      .map((c) => `${c.file}#${c.path}`);
    expect(missing).toEqual([]);
  });

  it("cites the false-alarm verdict and the calibration fields", () => {
    const paths = citations(doc).map((c) => c.path);
    for (const p of [
      "headline.falseAlarmTarget.verdict",
      "calibration.saturated",
      "calibration.baselineSentence",
    ]) {
      expect(paths).toContain(p);
    }
  });

  it("says plainly that the detector does not meet the target when the scoreboard says so", () => {
    const verdict = (scoreboard as { headline: { falseAlarmTarget: { verdict: string } } }).headline
      .falseAlarmTarget.verdict;
    if (verdict === "does not meet") expect(doc).toContain("does not meet the target");
  });

  it("lists every setting with the kind that the settings file gives it", () => {
    const rows = settingKindRows(doc);
    const wrong = Object.entries(settingsFile.settings)
      .filter(([name, s]) => rows.get(name) !== s.kind)
      .map(([name, s]) => `${name}: file says ${s.kind}, document says ${rows.get(name)}`);
    expect(wrong).toEqual([]);
    const unknown = [...rows.keys()].filter((name) => !(name in settingsFile.settings));
    expect(unknown).toEqual([]);
  });

  it("lists the assumptions together, in the order of the settings file", () => {
    expect(assumptionBullets(doc)).toEqual(settingsFile.assumptions);
  });

  it("records every decision of the specification", () => {
    const spec = read(".kiro/specs/detection-engine/requirements.md");
    const ids = [...spec.matchAll(/^(\d+)\. \*\*/gm)].map((m) => Number(m[1]));
    expect(ids.length).toBeGreaterThan(0);
    const missing = ids.filter((id) => !new RegExp(`\\*\\*D${id}\\. `).test(doc));
    expect(missing).toEqual([]);
  });

  it("states the routes threshold, the dilution and the uncalibrated attribution", () => {
    expect(doc).toMatch(/routesIntactThreshold.*chosen after the fifteen routing ratios/s);
    expect(doc).toMatch(/Dilution inside a block \(D44\)/);
    expect(doc).toMatch(/The attribution is uncalibrated/);
  });
});

describe("the checks on the document", () => {
  const board: Json = { a: { value: 176, rate: 10.607521697203472 }, list: [25, 16592] };

  it("collects the numbers of the scoreboard", () => {
    expect(scoreboardNumbers(board).sort((x, y) => x - y)).toEqual([
      10.607521697203472, 25, 176, 16592,
    ]);
  });

  it("fails on a typed count, a thousands-separated count and a rounded rate", () => {
    const text = "There were 176 alarms in 16,592 zone-hours, a rate of 10.608 per thousand.";
    expect(typedScoreboardNumbers(text, board).sort()).toEqual(["10.608", "16,592", "176"]);
  });

  it("ignores decision ids, piece numbers and code", () => {
    const text = "See D25 and piece 25. The sum is `176` and\n```\n16592\n```\nnothing more.";
    expect(typedScoreboardNumbers(text, board)).toEqual([]);
    expect(proseWithoutCode(text)).not.toMatch(/176|16592/);
  });

  it("flags a blackout in a sentence about a kind that is not electrical", () => {
    const bad = [
      "An internet disruption is not a blackout.",
      "The kind `undetermined` never means a power outage.",
      "A blackout of kind internet_disruption is a mistake.",
    ].join(" ");
    expect(powerWordsInNonElectricalSentences(bad)).toHaveLength(3);
    const good = "A blackout needs the kind `electrical`. An internet disruption is a disruption.";
    expect(powerWordsInNonElectricalSentences(good)).toEqual([]);
  });

  it("resolves dotted paths, including keys that hold a dot", () => {
    const j: Json = { settings: { "cadenceFloor.wspr": { value: 1 } }, x: { y: [1] } };
    expect(resolvePath(j, "settings.cadenceFloor.wspr")).toBe(true);
    expect(resolvePath(j, "x.y")).toBe(true);
    expect(resolvePath(j, "x.z")).toBe(false);
  });

  it("detects any scoreboard integer written into prose (property)", () => {
    // **Validates: Requirements 33.2**
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1_000_000 }), (n) => {
        const text = `The run found ${n} cases.`;
        expect(typedScoreboardNumbers(text, { v: n })).toEqual([String(n)]);
      }),
    );
  });
});
