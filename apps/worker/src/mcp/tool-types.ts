// The shape of a tool and the argument schemas the tools share.
import type { ToolContext } from "./context.js";

export interface Tool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly run: (
    args: Record<string, unknown>,
    c: ToolContext,
  ) => Promise<Record<string, unknown> | string>;
}

export const zoneArg = {
  type: "string",
  pattern: "^[A-Za-z]{2}$",
  description: "ISO 3166-1 alpha-2 country code",
};
export const NONE = { type: "object", properties: {}, additionalProperties: false };
export const full = {
  type: "boolean",
  default: false,
  description: "true answers the whole entries of the state file, not the short form",
};

export const round2 = (x: number): number => Math.round(x * 100) / 100;
