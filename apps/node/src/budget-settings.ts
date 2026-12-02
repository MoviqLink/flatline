/**
 * Budget assumptions for docs/NODE.md. They are design assumptions for a reference design that
 * was never built, so none of them is a measurement. The program does not read them: only the
 * document generator does. Every figure of the power budget is one of these, one of
 * NODE_SETTINGS, or arithmetic on them (see node-doc-budget.ts).
 */
import type { Setting } from "./settings.ts";

export const BUDGET_ASSUMPTIONS = {
  boardWatts: {
    value: 2,
    kind: "assumption",
    meaning:
      "Average electrical load of the board and its network link over a day, in watts, taken at the battery side of the converter. The node mostly sleeps between reads.",
  },
  sensorWatts: {
    value: 0.1,
    kind: "assumption",
    meaning: "Average load of the mains sensor, in watts.",
  },
  converterEfficiency: {
    value: 0.85,
    kind: "assumption",
    meaning: "Share of battery energy that reaches the board after voltage conversion.",
  },
  autonomyDays: {
    value: 2,
    kind: "assumption",
    meaning:
      "Days the node must run on the battery alone, with no sun. A blackout can outlast the sun.",
  },
  usableDepth: {
    value: 0.8,
    kind: "assumption",
    meaning:
      "Share of the nominal battery capacity that may be used. Keeping some charge in reserve protects the cells.",
  },
  peakSunHours: {
    value: 2,
    kind: "assumption",
    meaning:
      "Hours per day, on a poor winter day, at which the panel gives its rated power. A value for sizing, not a forecast for any place.",
  },
  chainEfficiency: {
    value: 0.7,
    kind: "assumption",
    meaning:
      "Share of the panel energy that ends up in the load: charge controller, battery round trip, dirt and a fixed angle.",
  },
  reportBodyBytes: {
    value: 100,
    kind: "assumption",
    meaning:
      "Size in bytes of one report body as JSON: four keys, a UUID, an epoch time and a zone. The request headers are not counted.",
  },
} as const satisfies Record<string, Setting<number>>;
