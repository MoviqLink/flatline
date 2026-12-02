import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { invalidArgument, invalidWeekOffset, tooManyBins } from "./errors.ts";
import type { ToolError } from "./errors.ts";
import { compareTool } from "./compare-tool.ts";
import { listEventsTool, listWitnessesTool } from "./list-tools.ts";
import { scoreboardTool } from "./scoreboard-tool.ts";
import { targetTool } from "./target-tool.ts";
import { windowTool } from "./window-tool.ts";
import type { ToolDefinition, ToolResult } from "./tool-types.ts";

const SERVER_NAME = "outage-lab";
const SERVER_VERSION = "0.0.0";

function errorResult(text: string): ToolError {
  return { isError: true, content: [{ type: "text", text }] };
}

/** Turns the first schema issue into the error the design names for it. */
function validationError(error: z.ZodError, rawArgs: Record<string, unknown>): ToolError {
  const issue = error.issues[0];
  const name = String(issue?.path[0] ?? "arguments");
  if (name === "weekOffset") return invalidWeekOffset(rawArgs.weekOffset);
  if (name === "binCount" && issue?.code === "too_big" && typeof rawArgs.binCount === "number") {
    return tooManyBins(rawArgs.binCount);
  }
  return invalidArgument(name, issue?.message ?? "invalid value");
}

/** Keeps the repository's absolute path out of any message that leaves the server. */
function scrub(message: string, repoRoot: string): string {
  return repoRoot.length === 0 ? message : message.split(repoRoot).join(".");
}

/**
 * Runs one tool call. Arguments are validated against the tool's schema before the handler
 * (and so before any file read). Nothing thrown by the handler escapes: it becomes a tool
 * result with `isError: true`.
 */
async function runTool(
  tool: ToolDefinition,
  rawArgs: Record<string, unknown>,
  repoRoot: string,
): Promise<ToolResult> {
  const parsed = z.object(tool.inputShape).safeParse(rawArgs);
  if (!parsed.success) return validationError(parsed.error, rawArgs);
  try {
    const output = await tool.handler(parsed.data as never, { repoRoot });
    if ("ok" in output) {
      return { content: [{ type: "text", text: JSON.stringify(output.ok, null, 2) }] };
    }
    return output;
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unexpected failure";
    return errorResult(`Tool ${tool.name} failed: ${scrub(reason, repoRoot)}.`);
  }
}

/** The six tools served by default, in the order they are listed. */
export const DEFAULT_TOOLS: readonly ToolDefinition[] = [
  listEventsTool,
  listWitnessesTool,
  windowTool,
  targetTool,
  compareTool,
  scoreboardTool,
];

/**
 * Builds the Outage Lab server. It serves the six default tools unless a list is passed
 * (tests do). The caller connects a transport.
 */
export function createServer(
  repoRoot: string,
  tools: readonly ToolDefinition[] = DEFAULT_TOOLS,
): Server {
  const server = new Server(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { capabilities: { tools: {} } },
  );
  const byName = new Map(tools.map((tool) => [tool.name, tool]));

  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: {
        ...z.toJSONSchema(z.object(tool.inputShape), { io: "input" }),
        type: "object" as const,
      },
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const tool = byName.get(request.params.name);
    const result =
      tool === undefined
        ? errorResult(`Unknown tool "${request.params.name}".`)
        : await runTool(tool, request.params.arguments ?? {}, repoRoot);
    return { ...result };
  });

  return server;
}
