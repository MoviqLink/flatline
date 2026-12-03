import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readScoreboardFile } from "./scoreboard";

const fact = {
  value: 12,
  unit: "events",
  sourceId: ["reference"],
  observedAt: "2025-04-28T10:33:00Z",
  retrievedAt: "2025-05-01T00:00:00Z",
  certainty: "measured",
};

function valid(): Record<string, unknown> {
  return {
    headline: {
      gateStatus: "pass",
      settingsHash: "7f3a1c9e",
      eventsDetected: fact,
      falseAlarms: { ...fact, unit: "alarms per 1,000 zone-hours", isUpperBound: true },
      delay: "not defined",
      confirmedRate: "not run",
      ready: true,
    },
    detection: { rows: [], ablation: [] },
    controls: { zoneHours: 100 },
    creditLines: ["Data: RIPE Atlas (RIPE NCC)"],
  };
}

describe("readScoreboardFile", () => {
  it("accepts a valid file", () => {
    const r = readScoreboardFile(valid());
    expect(r.ok).toBe(true);
  });

  it("keeps 'not run' and 'not defined' as strings", () => {
    const r = readScoreboardFile(valid());
    if (!r.ok) throw new Error("expected ok");
    expect(r.value.headline["confirmedRate"]).toBe("not run");
    expect(r.value.headline["delay"]).toBe("not defined");
  });

  it("rejects a missing headline with its path", () => {
    const f = valid();
    delete f["headline"];
    expect(readScoreboardFile(f)).toEqual({ ok: false, path: "headline" });
  });

  it("names a malformed headline field", () => {
    const f = valid();
    (f["headline"] as Record<string, unknown>)["bad"] = { value: 1 };
    expect(readScoreboardFile(f)).toEqual({ ok: false, path: "headline.bad" });
  });

  it("rejects missing detection rows, ablation, controls and credit lines", () => {
    const a = valid();
    a["detection"] = { ablation: [] };
    expect(readScoreboardFile(a)).toEqual({ ok: false, path: "detection.rows" });
    const b = valid();
    b["detection"] = { rows: [] };
    expect(readScoreboardFile(b)).toEqual({ ok: false, path: "detection.ablation" });
    const c = valid();
    delete c["controls"];
    expect(readScoreboardFile(c)).toEqual({ ok: false, path: "controls" });
    const d = valid();
    d["creditLines"] = [1];
    expect(readScoreboardFile(d)).toEqual({ ok: false, path: "creditLines" });
  });

  it.each([null, 42, "x", []])("rejects %j without throwing", (input) => {
    expect(readScoreboardFile(input).ok).toBe(false);
  });
});

describe("engine file", () => {
  const file = JSON.parse(
    readFileSync(new URL("../../../validation/scoreboard.json", import.meta.url), "utf8"),
  ) as Record<string, unknown>;

  it("accepts the committed validation/scoreboard.json", () => {
    const r = readScoreboardFile(file);
    if (!r.ok) throw new Error(`rejected at ${r.path}`);
    expect(r.value.detection.rows).toHaveLength(13);
    expect(r.value.detection.ablation).toHaveLength(9);
    for (const k of [
      "falseAlarmsWatch",
      "falseAlarmsConfirmed",
      "falseAlarmsConfirmedTwoOrMoreBlocks",
    ]) {
      expect(r.value.headline[k]).toHaveProperty("upperLimit95");
    }
    expect(r.value.verdict?.["statement"]).toBeTypeOf("string");
  });

  it("names the broken field of a group", () => {
    const h = file["headline"] as Record<string, Record<string, unknown>>;
    const bad = {
      ...file,
      headline: { ...h, falseAlarmsWatch: { ...h["falseAlarmsWatch"], rate: "x" } },
    };
    expect(readScoreboardFile(bad)).toEqual({ ok: false, path: "headline.falseAlarmsWatch.rate" });
  });

  it("names a missing engine part", () => {
    const d = file["detector"] as Record<string, unknown>;
    const rest = { ...d };
    delete rest["ablation"];
    expect(readScoreboardFile({ ...file, detector: rest })).toEqual({
      ok: false,
      path: "detector.ablation",
    });
  });
});
