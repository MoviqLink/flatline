import type { ScoreboardHeadline } from "./types.js";
import { brokenHeadlineField, isRecord } from "./scoreboard-checks.js";
import { readEngineParts, readOldParts } from "./scoreboard-view.js";

type Figure = ScoreboardHeadline[string];

/** A rate with its upper limit, its counts and its two flags. Each Fact keeps its own certainty. */
export interface ScoreboardGroup {
  readonly rate: Figure;
  readonly upperLimit95: Figure;
  readonly alarms: Figure;
  readonly zoneHours: Figure;
  readonly isUpperBound: boolean;
  readonly boundedNotVerified: boolean;
}

/** The headline as written: figures, groups kept whole, and other records passed through. */
export interface ScoreboardHeadlineView {
  readonly [field: string]: Figure | ScoreboardGroup | Readonly<Record<string, unknown>>;
}

/** The one view the page reads. `detection` holds the event rows and the ablation rows. */
export interface ScoreboardFile {
  readonly headline: ScoreboardHeadlineView;
  readonly detection: {
    readonly rows: readonly unknown[];
    readonly ablation: readonly unknown[];
  };
  /** The control accounting. */
  readonly controls: Readonly<Record<string, unknown>>;
  /** `falseAlarmVerdict` of the engine file, when present. Its statement is shown as written. */
  readonly verdict?: Readonly<Record<string, unknown>>;
  readonly creditLines: readonly string[];
}

export type ScoreboardReadResult =
  | { readonly ok: true; readonly value: ScoreboardFile }
  | { readonly ok: false; readonly path: string };

/**
 * Accepts the engine file (rows in detector.detector.events, ablation in detector.ablation,
 * accounting in detector.detector.accounting) and the old shape. First failure wins: the file,
 * `headline` and its fields, the parts, `creditLines`. Never throws.
 */
export function readScoreboardFile(input: unknown): ScoreboardReadResult {
  try {
    if (!isRecord(input)) return { ok: false, path: "" };
    const headline = input["headline"];
    if (!isRecord(headline)) return { ok: false, path: "headline" };
    const broken = brokenHeadlineField(headline);
    if (broken !== null) return { ok: false, path: broken };
    const parts = "detector" in input ? readEngineParts(input) : readOldParts(input);
    if ("path" in parts) return { ok: false, path: parts.path };
    const credits = input["creditLines"];
    if (!Array.isArray(credits) || !credits.every((c) => typeof c === "string")) {
      return { ok: false, path: "creditLines" };
    }
    const verdict = isRecord(input["falseAlarmVerdict"]) ? input["falseAlarmVerdict"] : undefined;
    const value: ScoreboardFile = {
      headline: headline as ScoreboardHeadlineView,
      detection: { rows: parts.rows, ablation: parts.ablation },
      controls: parts.controls,
      ...(verdict === undefined ? {} : { verdict }),
      creditLines: credits as string[],
    };
    return { ok: true, value };
  } catch {
    return { ok: false, path: "" };
  }
}
