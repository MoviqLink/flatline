// TEST SUPPORT. Maps a bundle to its simulated form: every Fact (an object with `sourceId` and
// `certainty`), series included, gets "simulation:" source ids and the certainty "inferred".
function mapValue(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(mapValue);
  if (typeof v !== "object" || v === null) return v;
  const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapValue(x)]));
  const ids = o["sourceId"];
  if (Array.isArray(ids) && typeof o["certainty"] === "string") {
    o["sourceId"] = ids.map((s: unknown) => `simulation:${String(s)}`);
    o["certainty"] = "inferred";
  }
  return o;
}

export function asSimulation<T>(value: T): T {
  return mapValue(value) as T;
}
