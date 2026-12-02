import type { ScoreboardHeadline } from "./types.js";

/** The parts of validation/scoreboard.json that the scoreboard page reads. Other fields pass through. */
export interface ScoreboardFile {
  readonly headline: ScoreboardHeadline;
  readonly detection: {
    readonly rows: readonly unknown[];
    readonly ablation: readonly unknown[];
  };
  readonly controls: Readonly<Record<string, unknown>>;
  readonly creditLines: readonly string[];
}

export type ScoreboardReadResult =
  | { readonly ok: true; readonly value: ScoreboardFile }
  | { readonly ok: false; readonly path: string };

const CERTAINTIES: readonly string[] = ["official", "measured", "inferred", "reference"];

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isTime(x: unknown): boolean {
  return (typeof x === "number" && Number.isFinite(x)) || (typeof x === "string" && x.length > 0);
}

function isFactLike(x: unknown): boolean {
  if (!isRecord(x)) return false;
  return (
    typeof x["value"] === "number" &&
    Number.isFinite(x["value"]) &&
    typeof x["unit"] === "string" &&
    Array.isArray(x["sourceId"]) &&
    x["sourceId"].every((s) => typeof s === "string") &&
    isTime(x["observedAt"]) &&
    isTime(x["retrievedAt"]) &&
    typeof x["certainty"] === "string" &&
    CERTAINTIES.includes(x["certainty"])
  );
}

function isHeadlineValue(x: unknown): boolean {
  if (typeof x === "boolean" || typeof x === "string") return true;
  if (typeof x === "number") return Number.isFinite(x);
  return isFactLike(x);
}

/**
 * Check order, first failure wins: the file is an object; `headline` is an object; each headline
 * field in key order; `detection`, `detection.rows`, `detection.ablation`; `controls`;
 * `creditLines`. Never throws.
 */
export function readScoreboardFile(input: unknown): ScoreboardReadResult {
  try {
    if (!isRecord(input)) return { ok: false, path: "" };
    const headline = input["headline"];
    if (!isRecord(headline)) return { ok: false, path: "headline" };
    for (const key of Object.keys(headline)) {
      if (!isHeadlineValue(headline[key])) return { ok: false, path: `headline.${key}` };
    }
    const detection = input["detection"];
    if (!isRecord(detection)) return { ok: false, path: "detection" };
    if (!Array.isArray(detection["rows"])) return { ok: false, path: "detection.rows" };
    if (!Array.isArray(detection["ablation"])) return { ok: false, path: "detection.ablation" };
    if (!isRecord(input["controls"])) return { ok: false, path: "controls" };
    const credits = input["creditLines"];
    if (!Array.isArray(credits) || !credits.every((c) => typeof c === "string")) {
      return { ok: false, path: "creditLines" };
    }
    return { ok: true, value: input as unknown as ScoreboardFile };
  } catch {
    return { ok: false, path: "" };
  }
}
