// What a tool is given, and the helpers every tool shares: the time of the reading, its
// staleness, and the reading of one zone.
import type { StateFile } from "@flatline/catalog-types";

export interface ToolContext {
  /** api/v1/state.json, or null when the origin does not give it. */
  readonly state: () => Promise<StateFile | null>;
  /** One file of the live reading by path under live-out, or null. */
  readonly file: (path: string) => Promise<string | null>;
  /** One JSON file of the built site, or null. */
  readonly site: (path: string) => Promise<unknown>;
  /** UTC epoch seconds. */
  readonly now: number;
}

/** The time of the reading and whether it is stale. A missing reading is stale. */
export async function stamp(
  c: ToolContext,
): Promise<{ generatedAt: string | null; stale: boolean; staleAfterSeconds: number }> {
  const s = await c.state();
  const limit = s?.reading.staleAfterSeconds ?? 2700;
  if (s === null) return { generatedAt: null, stale: true, staleAfterSeconds: limit };
  const age = c.now - Date.parse(s.reading.generatedAt) / 1000;
  return {
    generatedAt: s.reading.generatedAt,
    stale: !(age >= 0 && age <= limit),
    staleAfterSeconds: limit,
  };
}

export const code = (a: Record<string, unknown>): string | null =>
  typeof a["zone"] === "string" && /^[A-Za-z]{2}$/.test(a["zone"]) ? a["zone"].toUpperCase() : null;

export async function zoneOf(
  a: Record<string, unknown>,
  c: ToolContext,
): Promise<{ zone: string; s: StateFile } | string> {
  const zone = code(a);
  if (zone === null) return "The argument `zone` must be a two-letter country code.";
  const s = await c.state();
  if (s === null) return "The live reading is not available right now.";
  return s.zones[zone] === undefined ? `Zone ${zone} is not in the watch list.` : { zone, s };
}
