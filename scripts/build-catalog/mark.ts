// Provenance of a simulation: every Fact (an object with `sourceId` and `certainty`), series
// included, gets "simulation:" source ids and the certainty "inferred", and every credit line
// names the scenario instead of a real source. The engine runs on the plain registry ids, because
// its settings (cadence floors) are keyed by them; the marking happens once, on the output.
import { SIMULATION_PREFIX } from "@flatline/catalog-types";

export const SIMULATION_CREDIT =
  "Simulated data, not a measurement. Scenario: scripts/build-catalog/scenario/scenario.json";

function mark(v: unknown, key: string): unknown {
  if (Array.isArray(v)) {
    if (key === "creditLines") return [SIMULATION_CREDIT];
    return v.map((x) => mark(x, ""));
  }
  if (typeof v !== "object" || v === null) return key === "creditLine" ? SIMULATION_CREDIT : v;
  const o: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) o[k] = mark(x, k);
  const ids = o["sourceId"];
  if (Array.isArray(ids) && typeof o["certainty"] === "string") {
    o["sourceId"] = ids.map((s: unknown) =>
      String(s).startsWith(SIMULATION_PREFIX) ? s : `${SIMULATION_PREFIX}${String(s)}`,
    );
    o["certainty"] = "inferred";
  }
  return o;
}

export function markSimulated<T>(value: T): T {
  return mark(value, "") as T;
}
