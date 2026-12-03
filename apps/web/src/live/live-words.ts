// Words of the live reading. Pure. The two restricted words appear only for an electrical kind.
import type { StateKindName } from "@flatline/catalog-types";

export interface ZoneRef {
  readonly name: string;
  readonly kind: StateKindName | null;
}

export const NO_LIVE_SENTENCE = "No live reading yet.";
export const STALE_SENTENCE = "The live reading is stale.";
export const NO_ZONE_SENTENCE = "No zone has a usable reading.";
export const QUIET_SENTENCE = "No blackout detected.";

/** "Spain", "Spain and Portugal", "Spain, Portugal and 2 more". At most two names. */
export function nameList(names: readonly string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

/** "just now", "4 min ago", "2 h ago", "3 days ago". */
export function ageText(seconds: number): string {
  const s = Math.max(0, seconds);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return `${d} ${d === 1 ? "day" : "days"} ago`;
}

/** Confirmed wins over watch. "Power outage" only when every confirmed zone is electrical. */
export function sentenceFor(confirmed: readonly ZoneRef[], watch: readonly ZoneRef[]): string {
  if (confirmed.length > 0) {
    const where = nameList(confirmed.map((z) => z.name));
    if (confirmed.every((z) => z.kind === "electrical"))
      return `Power outage confirmed in ${where}.`;
    if (confirmed.every((z) => z.kind === "internet_disruption")) {
      return `Internet disruption confirmed in ${where}.`;
    }
    return `Disruption confirmed in ${where}, cause undetermined.`;
  }
  if (watch.length > 0)
    return `Something is wrong in ${nameList(watch.map((z) => z.name))}. Not confirmed yet.`;
  return QUIET_SENTENCE;
}
