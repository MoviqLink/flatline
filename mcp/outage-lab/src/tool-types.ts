import type { RegistryEntry } from "@flatline/adapters";
import type { ZodRawShape } from "zod";
import type { ToolError } from "./errors.ts";

/** A normal answer: the repository has not produced this yet. Never an error. */
export type NotBuiltYet = { status: "not-built-yet"; reason: string };
/** A normal answer: the payloads of a non-storable witness are not on this machine. */
export type FixturesAbsent = { status: "fixtures-absent"; hint: string };
/** A normal answer: no reference value exists for this event or statistic. */
export type NoReference = {
  status: "no-reference";
  events: readonly string[];
  statistics: readonly string[];
};
/** A normal answer: the engine knows the event but has no value for the statistic. */
export type NoEngineValue = { status: "no-engine-value" };

export type CertaintyLabel = "measured" | "reference" | "inferred";

/** Envelope for every figure that comes from a witness (see .kiro/steering/data-truth.md). */
export interface Fact<V> {
  value: V;
  unit: string;
  sourceId: RegistryEntry["id"];
  /** ISO 8601, start of the Window. */
  observedAt: string;
  /** ISO 8601. */
  retrievedAt: string;
  certainty: CertaintyLabel;
  creditLine: string;
}

/** A successful tool result: one JSON text block, `isError` absent or false. */
export interface ToolOk {
  isError?: false;
  content: [{ type: "text"; text: string }];
}

export type ToolResult = ToolOk | ToolError;

/** What a handler returns: a JSON-serialisable value or a ready-made error. */
export type HandlerOutput = { ok: unknown } | ToolError;

export interface ToolContext {
  repoRoot: string;
}

/**
 * One tool: its name, description, raw argument shape and handler. `server.ts` is the only
 * place that registers definitions. The arguments reach `handler` already validated.
 */
export interface ToolDefinition<Args = never> {
  name: string;
  description: string;
  inputShape: ZodRawShape;
  handler: (args: Args, context: ToolContext) => HandlerOutput | Promise<HandlerOutput>;
}
