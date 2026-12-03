// The five read-only tools. Each answers from the files of the live reading and the built site,
// and each result says when the reading was made and whether it is stale. No model is called and
// nothing is stored.
import { code, stamp } from "./context.js";
import type { ToolContext } from "./context.js";
import { isRecord } from "./rpc.js";
import { NONE, zoneArg } from "./tool-types.js";
import type { Tool } from "./tool-types.js";
import { ZONE_TOOLS } from "./zone-tools.js";

export type { ToolContext } from "./context.js";

export interface ToolResult {
  readonly content: readonly { readonly type: "text"; readonly text: string }[];
  readonly structuredContent: Record<string, unknown>;
  readonly isError?: boolean;
}

export const TOOLS: readonly Tool[] = [
  ...ZONE_TOOLS,
  {
    name: "get_line",
    description:
      "The answer for one zone as one line of plain text, long or short, as written for radio links.",
    inputSchema: {
      type: "object",
      properties: {
        zone: zoneArg,
        size: { type: "string", enum: ["long", "short"], default: "long" },
      },
      required: ["zone"],
      additionalProperties: false,
    },
    run: async (a, c) => {
      const zone = code(a);
      const size = a["size"] ?? "long";
      if (zone === null || (size !== "long" && size !== "short"))
        return "Arguments: `zone` (two letters) and `size` (long or short).";
      const text = await c.file(`/api/v1/line/${zone}${size === "short" ? ".short" : ""}.txt`);
      if (text === null) return `No line for zone ${zone} in the live reading.`;
      return { ...(await stamp(c)), zone, size, line: text.replace(/\n$/, "") };
    },
  },
  {
    name: "list_blackouts",
    description: "The catalogue of past events that can be replayed, from open archives.",
    inputSchema: NONE,
    run: async (_a, c) => {
      const index = await c.site("/catalog/index.json");
      if (!isRecord(index) || !Array.isArray(index["events"]))
        return "The catalogue is not available right now.";
      return { ...(await stamp(c)), events: index["events"] };
    },
  },
  {
    name: "get_scoreboard",
    description:
      "The headline figures of the validation scoreboard: events detected, false alarms, delay.",
    inputSchema: NONE,
    run: async (_a, c) => {
      const board = await c.site("/validation/scoreboard.json");
      if (!isRecord(board) || !isRecord(board["headline"]))
        return "The scoreboard is not available right now.";
      return {
        ...(await stamp(c)),
        headline: board["headline"],
        creditLines: board["creditLines"] ?? [],
      };
    },
  },
];

export async function callTool(
  name: string,
  args: unknown,
  c: ToolContext,
): Promise<ToolResult | null> {
  const tool = TOOLS.find((t) => t.name === name);
  if (tool === undefined) return null;
  const out = await tool.run(isRecord(args) ? args : {}, c);
  const error = typeof out === "string";
  const structured = error ? { error: out, ...(await stamp(c)) } : out;
  return {
    content: [{ type: "text", text: JSON.stringify(structured) }],
    structuredContent: structured,
    ...(error ? { isError: true } : {}),
  };
}
