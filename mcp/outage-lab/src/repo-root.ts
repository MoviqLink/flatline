import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function isRepoRoot(dir: string): boolean {
  const pkg = join(dir, "package.json");
  if (!existsSync(pkg)) return false;
  try {
    const parsed: unknown = JSON.parse(readFileSync(pkg, "utf8"));
    return typeof parsed === "object" && parsed !== null && "workspaces" in parsed;
  } catch {
    return false;
  }
}

/**
 * Resolves the repository root: the closest parent directory whose package.json declares
 * `workspaces`. Tests pass `override` to point the server at a temporary tree.
 */
export function resolveRepoRoot(override?: string, from: string = import.meta.url): string {
  if (override !== undefined) return resolve(override);
  let dir = dirname(fileURLToPath(from));
  for (;;) {
    if (isRepoRoot(dir)) return dir;
    const parent = dirname(dir);
    if (parent === dir) throw new Error("Repository root not found.");
    dir = parent;
  }
}
