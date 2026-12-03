// Provenance check: a recorded bundle holds no simulated Fact, and a simulation holds only
// simulated Facts. An object is a Fact when it has a `sourceId` list of strings and a
// `certainty` text. A simulated Fact has every source id prefixed with "simulation:" and the
// certainty "inferred". The walk uses an explicit stack, so deep JSON cannot overflow.
export const SIMULATION_PREFIX = "simulation:";

type Kind = "recorded" | "simulation";

function isFact(o: Record<string, unknown>): boolean {
  const ids = o["sourceId"];
  return (
    Array.isArray(ids) &&
    ids.every((s: unknown) => typeof s === "string") &&
    typeof o["certainty"] === "string"
  );
}

function factFails(o: Record<string, unknown>, kind: Kind): boolean {
  const simulated = (o["sourceId"] as string[]).map((s) => s.startsWith(SIMULATION_PREFIX));
  if (kind === "recorded") return simulated.some(Boolean);
  return !simulated.every(Boolean) || o["certainty"] !== "inferred";
}

/** The path of the first Fact that does not match `kind`, or null. Never throws. */
export function checkProvenance(bundle: unknown, kind: Kind): string | null {
  const stack: { value: unknown; path: string }[] = [{ value: bundle, path: "$" }];
  while (stack.length > 0) {
    const { value, path } = stack.pop() as { value: unknown; path: string };
    if (typeof value !== "object" || value === null) continue;
    if (Array.isArray(value)) {
      for (let i = value.length - 1; i >= 0; i--) {
        stack.push({ value: value[i], path: `${path}[${i}]` });
      }
      continue;
    }
    const o = value as Record<string, unknown>;
    if (isFact(o) && factFails(o, kind)) return path;
    for (const key of Object.keys(o).reverse()) {
      stack.push({ value: o[key], path: path === "$" ? key : `${path}.${key}` });
    }
  }
  return null;
}
