import { expect, it } from "vitest";
import { recordedLosses } from "./node-outages.js";
import type { TerritoryNode, TerritoryObservation } from "./territory-types.js";

const node: TerritoryNode = {
  id: "test",
  sourceId: "ripe-atlas",
  family: "probe",
  longitude: 0,
  latitude: 0,
  locationPrecision: "published-probe",
  precisionKm: null,
  lastObservedAt: 90,
  cadenceSeconds: null,
  status: "unknown",
  observations: [],
};
const event = (at: number, connected: number, startAt = 0): TerritoryObservation => ({
  observedAt: at,
  status: connected ? "reporting" : "quiet",
  metrics: { atlasConnected: connected },
  archiveWindow: { startAt, endAt: startAt + 60 },
});
it("pairs explicit edges at second precision within a captured window", () => {
  expect(
    recordedLosses({
      ...node,
      observations: [event(14, 1), event(10, 0), event(10, 0), event(12, 0)],
    }),
  ).toEqual([{ from: 10, until: 14 }]);
});
it("keeps an unresolved loss open across a gap, conflicting events or daily inventory", () => {
  expect(
    recordedLosses({
      ...node,
      observations: [
        event(10, 0),
        event(14, 0),
        event(14, 1),
        event(24, 1),
        event(30, 0),
        { ...event(31, 1), timePrecision: "day" },
        event(70, 1, 65),
      ],
    }),
  ).toEqual([
    { from: 30, until: null },
    { from: 10, until: null },
  ]);
});
