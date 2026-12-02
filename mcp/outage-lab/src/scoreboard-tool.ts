import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { corruptFixture } from "./errors.ts";
import { toolShapes } from "./schemas.ts";
import type { NotBuiltYet, ToolDefinition } from "./tool-types.ts";

const SCOREBOARD_FILE = "validation/scoreboard.json";

/**
 * Reads validation/scoreboard.json and returns its `headline` as it is. The shape of the
 * file belongs to the detection engine, so no other field is named here. Never writes.
 */
export const scoreboardTool: ToolDefinition = {
  name: "scoreboard",
  description:
    "Return the headline of the validation scoreboard (validation/scoreboard.json) exactly as " +
    "the file holds it. When the file has no headline, return its top-level keys. When the " +
    "file has not been generated yet, say so.",
  inputShape: toolShapes.scoreboard,
  handler: (_args: unknown, { repoRoot }) => {
    const path = join(repoRoot, "validation", "scoreboard.json");
    if (!existsSync(path)) {
      const answer: NotBuiltYet = {
        status: "not-built-yet",
        reason: `${SCOREBOARD_FILE} has not been generated yet.`,
      };
      return { ok: answer };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(path, "utf8"));
    } catch (error) {
      const reason = error instanceof SyntaxError ? "invalid JSON" : "unreadable";
      return corruptFixture(SCOREBOARD_FILE, reason);
    }

    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return corruptFixture(SCOREBOARD_FILE, "top-level value is not an object");
    }

    if (Object.hasOwn(parsed, "headline")) {
      return { ok: { status: "ok", headline: (parsed as { headline: unknown }).headline } };
    }
    return { ok: { status: "no-headline", keys: Object.keys(parsed) } };
  },
};
