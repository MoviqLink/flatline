import { isRecord } from "./scoreboard-checks.js";

export interface ViewParts {
  readonly rows: readonly unknown[];
  readonly ablation: readonly unknown[];
  readonly controls: Readonly<Record<string, unknown>>;
}

/** The engine shape: events, accounting and ablation under `detector`. Or the path of the first missing part. */
export function readEngineParts(input: Record<string, unknown>): ViewParts | { path: string } {
  const outer = input["detector"];
  if (!isRecord(outer)) return { path: "detector" };
  const inner = outer["detector"];
  if (!isRecord(inner)) return { path: "detector.detector" };
  if (!Array.isArray(inner["events"])) return { path: "detector.detector.events" };
  if (!Array.isArray(outer["ablation"])) return { path: "detector.ablation" };
  if (!isRecord(inner["accounting"])) return { path: "detector.detector.accounting" };
  return { rows: inner["events"], ablation: outer["ablation"], controls: inner["accounting"] };
}

/** The old shape: detection.rows, detection.ablation, controls. */
export function readOldParts(input: Record<string, unknown>): ViewParts | { path: string } {
  const detection = input["detection"];
  if (!isRecord(detection)) return { path: "detection" };
  if (!Array.isArray(detection["rows"])) return { path: "detection.rows" };
  if (!Array.isArray(detection["ablation"])) return { path: "detection.ablation" };
  if (!isRecord(input["controls"])) return { path: "controls" };
  return { rows: detection["rows"], ablation: detection["ablation"], controls: input["controls"] };
}
