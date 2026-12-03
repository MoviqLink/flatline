const CERTAINTIES: readonly string[] = ["official", "measured", "inferred", "reference"];

export function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isTime(x: unknown): boolean {
  return (typeof x === "number" && Number.isFinite(x)) || (typeof x === "string" && x.length > 0);
}

export function isFactLike(x: unknown): boolean {
  if (!isRecord(x)) return false;
  return (
    typeof x["value"] === "number" &&
    Number.isFinite(x["value"]) &&
    typeof x["unit"] === "string" &&
    Array.isArray(x["sourceId"]) &&
    x["sourceId"].every((s) => typeof s === "string") &&
    isTime(x["observedAt"]) &&
    isTime(x["retrievedAt"]) &&
    typeof x["certainty"] === "string" &&
    CERTAINTIES.includes(x["certainty"])
  );
}

const GROUP_FACTS = ["rate", "upperLimit95", "alarms", "zoneHours"] as const;
const GROUP_FLAGS = ["isUpperBound", "boundedNotVerified"] as const;

/** A group is a record with a `rate` key: four Facts and two booleans. Returns the first broken sub-path. */
export function brokenGroupField(g: Record<string, unknown>): string | null {
  for (const k of GROUP_FACTS) if (!isFactLike(g[k])) return k;
  for (const k of GROUP_FLAGS) if (typeof g[k] !== "boolean") return k;
  return null;
}

/** First broken path under `headline.`, or null. Other plain records (calibration, target) pass through. */
export function brokenHeadlineField(headline: Record<string, unknown>): string | null {
  for (const key of Object.keys(headline)) {
    const x = headline[key];
    if (typeof x === "boolean" || typeof x === "string") continue;
    if (typeof x === "number") {
      if (!Number.isFinite(x)) return `headline.${key}`;
      continue;
    }
    if (!isRecord(x)) return `headline.${key}`;
    if ("rate" in x) {
      const sub = brokenGroupField(x);
      if (sub !== null) return `headline.${key}.${sub}`;
    } else if ("value" in x && !isFactLike(x)) return `headline.${key}`;
  }
  return null;
}
