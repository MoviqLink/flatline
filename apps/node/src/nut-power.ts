/** A local UPS observation, with no identity, location or raw NUT tokens. */
export type NutState = "utility" | "battery" | "unknown";
export type NutReason = "self-test" | "voltage-regulation" | "ambiguous" | "unavailable";

export interface NutStatus {
  readonly state: NutState;
  readonly reason?: NutReason;
}

export interface NutObservation extends NutStatus {
  readonly source: "nut";
  readonly observedAt: number;
}

const UNAVAILABLE = { state: "unknown", reason: "unavailable" } as const;
const AMBIGUOUS = { state: "unknown", reason: "ambiguous" } as const;
const POWER_FLAGS = new Set(["OL", "OB", "LB", "HB", "RB", "CHRG", "DISCHRG", "BOOST", "TRIM"]);

export const isLocalUpsName = (name: string): boolean => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name);

/** NUT's positive input flags may be qualified by other tokens. Unrecognised states are unusable. */
export function parseNutStatus(value: string | null): NutStatus {
  const clean = value?.trim() ?? "";
  if (clean === "") return UNAVAILABLE;
  if (!/^[A-Z]+(?:[ \t]+[A-Z]+)*$/.test(clean)) return AMBIGUOUS;
  const flags = new Set(clean.split(/[ \t]+/));
  if (flags.has("WAIT") || flags.has("NOCOMM")) return UNAVAILABLE;
  if (flags.has("CAL") || flags.has("TEST")) return { state: "unknown", reason: "self-test" };
  if ([...flags].some((flag) => !POWER_FLAGS.has(flag))) return AMBIGUOUS;

  const onLine = flags.has("OL");
  const onBattery = flags.has("OB");
  const boost = flags.has("BOOST");
  const trim = flags.has("TRIM");
  const regulating = boost || trim;
  if (onLine === onBattery || (boost && trim)) return AMBIGUOUS;
  if (onBattery && (regulating || flags.has("CHRG"))) return AMBIGUOUS;
  if (onLine && flags.has("DISCHRG")) return AMBIGUOUS;
  if (onLine && regulating) return { state: "utility", reason: "voltage-regulation" };
  return { state: onLine ? "utility" : "battery" };
}

const REASONS = new Set<NutReason>(["self-test", "voltage-regulation", "ambiguous", "unavailable"]);
const OBSERVATION_KEYS = new Set(["state", "reason", "source", "observedAt"]);

function observationOf(data: unknown): NutObservation | null {
  if (data === null || typeof data !== "object") return null;
  const value = data as Partial<NutObservation>;
  if (
    Object.keys(value).some((key) => !OBSERVATION_KEYS.has(key)) ||
    value.source !== "nut" ||
    (value.state !== "utility" && value.state !== "battery" && value.state !== "unknown") ||
    typeof value.observedAt !== "number" ||
    !Number.isSafeInteger(value.observedAt) ||
    value.observedAt < 0 ||
    (value.reason !== undefined && !REASONS.has(value.reason))
  )
    return null;
  return value as NutObservation;
}

export function parseNutObservation(text: string): NutObservation | null {
  try {
    return observationOf(JSON.parse(text));
  } catch {
    return null;
  }
}

export type KnownNutObservation = NutObservation & { readonly state: Exclude<NutState, "unknown"> };

export function knownNutState(observation: NutObservation): observation is KnownNutObservation {
  return observation.state !== "unknown";
}

export function parseNutEvents(text: string): readonly KnownNutObservation[] | null {
  try {
    const data: unknown = JSON.parse(text);
    if (!Array.isArray(data)) return null;
    const events: KnownNutObservation[] = [];
    for (const row of data) {
      const observation = observationOf(row);
      const last = events.at(-1);
      if (
        observation === null ||
        !knownNutState(observation) ||
        (last !== undefined &&
          (last.state === observation.state || last.observedAt >= observation.observedAt))
      )
        return null;
      events.push(observation);
    }
    return events;
  } catch {
    return null;
  }
}

export function readNutStatus(
  read: ((name: string) => string | null) | undefined,
  name: string,
): NutStatus {
  if (!isLocalUpsName(name)) return UNAVAILABLE;
  try {
    return parseNutStatus(read?.(name) ?? null);
  } catch {
    return UNAVAILABLE;
  }
}
