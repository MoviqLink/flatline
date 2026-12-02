// TEST DATA. A minimal valid Scoreboard_File for page tests. The figures are invented for the
// test and are not results. Never shipped.
import type { ScoreboardFile } from "@flatline/catalog-types";

const at = 1764673983;
const base = {
  sourceId: ["test-data"],
  observedAt: at,
  retrievedAt: at,
  certainty: "reference",
} as const;

export const testScoreboard: ScoreboardFile = {
  headline: {
    eventsDetected: { ...base, value: 1, unit: "events" },
    eventsTotal: { ...base, value: 1, unit: "events" },
    controlZoneHours: { ...base, value: 800, unit: "zone-hours" },
    falseAlarmRate: {
      ...base,
      value: 0.00375,
      unit: "alarms per 1,000 zone-hours",
      isUpperBound: true,
    },
    medianDelay: "not defined",
    ablation: "not run",
    gateStatus: "test data",
    settingsHash: "test-data",
  },
  detection: { rows: [], ablation: [] },
  controls: { zoneHours: 800 },
  creditLines: ["Data: RIPE Atlas (RIPE NCC)"],
};
