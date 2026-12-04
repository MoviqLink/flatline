import { isRecord } from "./mcp/rpc.js";

type ReadLocal = () => Promise<unknown>;
const SCOPE = "one-installation";
const JOURNAL_LIMIT = 200;
const STATUS_MAX_AGE = 60;
const REASONS = new Set(["self-test", "voltage-regulation", "ambiguous", "unavailable"]);

async function read(reader: ReadLocal): Promise<unknown> {
  try {
    return await reader();
  } catch {
    return null;
  }
}

/** Only measurements a volunteer explicitly publishes in the local NUT status file. */
export function localObservation(input: unknown, now: number) {
  if (
    !isRecord(input) ||
    input.source !== "nut" ||
    typeof input.observedAt !== "number" ||
    !Number.isSafeInteger(input.observedAt) ||
    input.observedAt < 0 ||
    typeof input.state !== "string" ||
    !["utility", "battery", "unknown"].includes(input.state)
  ) {
    return {
      scope: SCOPE,
      available: false as const,
      state: "unknown",
      observedAt: null,
      stale: true,
    };
  }
  const age = now - input.observedAt;
  const stale = age < 0 || age > STATUS_MAX_AGE;
  return {
    scope: SCOPE,
    source: "nut",
    available: true as const,
    observedAt: input.observedAt,
    state: stale ? "unknown" : input.state,
    lastObservedState: input.state,
    stale,
    staleAfterSeconds: STATUS_MAX_AGE,
    ...(typeof input.reason === "string" && REASONS.has(input.reason)
      ? { reason: input.reason }
      : {}),
  };
}

export async function readLocalStatus(reader: ReadLocal, now: number) {
  return localObservation(await read(reader), now);
}

export async function readLocalJournal(reader: ReadLocal, now: number) {
  const raw = await read(reader);
  const unavailable = { scope: SCOPE, available: false as const, events: [] };
  if (!Array.isArray(raw) || raw.length > JOURNAL_LIMIT) return unavailable;
  const events: { observedAt: number; state: string; reason?: string }[] = [];
  for (const value of raw) {
    const row = localObservation(value, now);
    if (!row.available || row.lastObservedState === "unknown" || row.observedAt > now)
      return unavailable;
    const last = events.at(-1);
    if (
      last !== undefined &&
      (last.observedAt >= row.observedAt || last.state === row.lastObservedState)
    ) {
      return unavailable;
    }
    events.push({
      observedAt: row.observedAt,
      state: row.lastObservedState,
      ...(row.reason ? { reason: row.reason } : {}),
    });
  }
  return { scope: SCOPE, available: true as const, events };
}
