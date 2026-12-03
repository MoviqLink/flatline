// The two zone tools: a short form by default, the whole entries of the state file with `full`.
import { stamp, zoneOf } from "./context.js";
import { full, round2, zoneArg } from "./tool-types.js";
import type { Tool } from "./tool-types.js";

export const ZONE_TOOLS: readonly Tool[] = [
  {
    name: "list_zones",
    description:
      "Every watched zone, one short entry each, from the live reading; with full true, the whole entries of the state file.",
    inputSchema: { type: "object", properties: { full }, additionalProperties: false },
    run: async (a, c) => {
      const s = await c.state();
      if (s === null) return "The live reading is not available right now.";
      const stamped = await stamp(c);
      if (a["full"] !== true) {
        const entries = Object.entries(s.zones);
        const count = (level: string): number =>
          entries.filter(([, z]) => z.level === level).length;
        const summary = `${String(entries.length)} zones: ${String(count("none"))} none, ${String(count("watch"))} watch, ${String(count("confirmed"))} confirmed, ${String(count("no_reading"))} no reading. Reading of ${stamped.generatedAt ?? "unknown time"}, ${stamped.stale ? "stale" : "fresh"}.`;
        return {
          ...stamped,
          summary,
          zones: entries.map(([zone, z]) =>
            z.level === "none"
              ? { zone, level: z.level }
              : { zone, level: z.level, kind: z.kind?.label ?? null, since: z.since, line: z.line },
          ),
        };
      }
      return {
        ...stamped,
        zones: Object.entries(s.zones).map(([zone, z]) => ({
          zone,
          name: z.name,
          level: z.level,
          probability: z.probability,
          kind: z.kind,
        })),
      };
    },
  },
  {
    name: "get_zone",
    description:
      "One zone of the live reading: level, probability, dark share, kind, since when, witnesses and its line; with full true, the whole entry and its grid entry.",
    inputSchema: {
      type: "object",
      properties: { zone: zoneArg, full },
      required: ["zone"],
      additionalProperties: false,
    },
    run: async (a, c) => {
      const z = await zoneOf(a, c);
      if (typeof z === "string") return z;
      const entry = z.s.zones[z.zone];
      if (a["full"] === true || entry === undefined) {
        return { ...(await stamp(c)), zone: z.zone, entry, grid: z.s.grid[z.zone] };
      }
      const share = entry.darkShare;
      const interval = entry.darkShareInterval;
      return {
        ...(await stamp(c)),
        zone: z.zone,
        name: entry.name,
        level: entry.level,
        bin: entry.bin,
        probability: entry.probability === null ? null : round2(entry.probability.value),
        kind: entry.kind?.label ?? null,
        darkShare:
          share === null
            ? null
            : {
                value: share.value,
                lower: interval?.lower?.value ?? null,
                upper: interval?.upper.value ?? null,
              },
        since: entry.since,
        supportingBlocks: entry.supportingBlocks,
        missingWitnesses: entry.missingWitnesses,
        line: entry.line,
      };
    },
  },
];
