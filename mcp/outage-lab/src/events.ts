import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface OutageEvent {
  id: string;
  /** UTC epoch seconds. */
  onsetUtc: number;
  /** ISO 8601, UTC. */
  onsetIso: string;
  countries: readonly string[];
}

const cache = new Map<string, readonly OutageEvent[]>();

function parseEvent(raw: unknown, index: number): OutageEvent {
  if (typeof raw !== "object" || raw === null) {
    throw new Error(`entry ${String(index)} is not an object`);
  }
  const { id, assumedOnsetUtc, countries } = raw as Record<string, unknown>;
  if (typeof id !== "string" || typeof assumedOnsetUtc !== "string") {
    throw new Error(`entry ${String(index)} lacks id or assumedOnsetUtc`);
  }
  if (!Array.isArray(countries) || !countries.every((c) => typeof c === "string")) {
    throw new Error(`entry ${String(index)} has no countries list`);
  }
  const ms = Date.parse(assumedOnsetUtc);
  if (Number.isNaN(ms)) throw new Error(`entry ${id} has an invalid onset`);
  return {
    id,
    onsetUtc: ms / 1000,
    onsetIso: new Date(ms).toISOString(),
    countries: countries as string[],
  };
}

/**
 * Loads `reference/events.json` once per repository root. Throws an Error with a plain
 * reason when the file is missing or malformed; callers map it to `corruptFixture`.
 */
export function loadEvents(repoRoot: string): readonly OutageEvent[] {
  const cached = cache.get(repoRoot);
  if (cached) return cached;
  const parsed: unknown = JSON.parse(
    readFileSync(join(repoRoot, "reference", "events.json"), "utf8"),
  );
  if (!Array.isArray(parsed)) throw new Error("top-level value is not a list");
  const events = parsed.map(parseEvent);
  cache.set(repoRoot, events);
  return events;
}

export function findEvent(repoRoot: string, id: string): OutageEvent | undefined {
  return loadEvents(repoRoot).find((e) => e.id === id);
}
