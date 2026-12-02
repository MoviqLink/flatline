import { z } from "zod";

/** The Window shared by every tool that reads one: a week offset and an optional Bin slice. */
const windowShape = {
  event: z.string(),
  zone: z.string(),
  witness: z.string(),
  weekOffset: z.number().int().min(0).max(3).default(0),
  firstBin: z.number().int().min(0).optional(),
  binCount: z.number().int().min(1).max(96).optional(),
};

const emptyShape = {};

const targetShape = {
  event: z.string(),
  statistic: z.string().optional(),
};

const compareShape = {
  event: z.string(),
  statistic: z.string(),
};

/** Raw shapes, as the SDK's `registerTool` expects them. */
export const toolShapes = {
  list_events: emptyShape,
  list_witnesses: emptyShape,
  window: windowShape,
  target: targetShape,
  compare: compareShape,
  scoreboard: emptyShape,
} as const;

export const toolSchemas = {
  list_events: z.object(toolShapes.list_events),
  list_witnesses: z.object(toolShapes.list_witnesses),
  window: z.object(toolShapes.window),
  target: z.object(toolShapes.target),
  compare: z.object(toolShapes.compare),
  scoreboard: z.object(toolShapes.scoreboard),
} as const;

export type ToolName = keyof typeof toolSchemas;
export type WindowArgs = z.infer<typeof toolSchemas.window>;
export type TargetArgs = z.infer<typeof toolSchemas.target>;
export type CompareArgs = z.infer<typeof toolSchemas.compare>;
