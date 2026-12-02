import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveRepoRoot } from "../repo-root.ts";
import { connectHarness, type TestHarness } from "./harness.ts";
import type { ToolDefinition } from "../tool-types.ts";

export interface FilteredRepoOptions {
  /** Real repository to mirror. Defaults to the repository this package lives in. */
  sourceRoot?: string;
  /**
   * Fixture folders under `fixtures/` to reduce to their `README.md` (for example `ioda`).
   * A folder without a `README.md` is removed.
   */
  hideFixtures?: readonly string[];
  /** Leave `validation/scoreboard.json` out of the copy. */
  hideScoreboard?: boolean;
  /** Leave `packages/engine` out of the copy. */
  hideEngine?: boolean;
}

export interface FilteredRepo {
  /** Absolute path of the temporary repository root. */
  root: string;
  /** Writes a file under the temporary root (never under the real repository). */
  writeFile: (relativePath: string, content: string) => void;
  /** Removes the temporary tree. Safe to call more than once. */
  cleanup: () => void;
}

function link(target: string, path: string): void {
  symlinkSync(target, path);
}

/** Mirrors `dir` as a real folder whose children are symlinks, skipping `skip`. */
function mirrorDir(source: string, dest: string, skip: (name: string) => boolean): void {
  mkdirSync(dest, { recursive: true });
  if (!existsSync(source)) return;
  for (const name of readdirSync(source)) {
    if (skip(name)) continue;
    link(join(source, name), join(dest, name));
  }
}

/**
 * Builds a temporary repository root that mirrors the real tree through symlinks, with the
 * chosen parts hidden. Real files are never copied or modified. `package.json` is a symlink,
 * so repo-root detection accepts the temporary root.
 */
export function createFilteredRepo(options: FilteredRepoOptions = {}): FilteredRepo {
  const source = options.sourceRoot ?? resolveRepoRoot();
  const hiddenFixtures = new Set(options.hideFixtures ?? []);
  const root = mkdtempSync(join(tmpdir(), "outage-lab-repo-"));

  const topLevel = ["package.json", "reference", "docs", "catalog", "scripts"];
  for (const name of topLevel) {
    if (existsSync(join(source, name))) link(join(source, name), join(root, name));
  }

  // fixtures/: every child is linked, except hidden folders which keep only README.md.
  const fixturesSource = join(source, "fixtures");
  const fixturesDest = join(root, "fixtures");
  mirrorDir(fixturesSource, fixturesDest, (name) => hiddenFixtures.has(name));
  for (const name of hiddenFixtures) {
    const readme = join(fixturesSource, name, "README.md");
    if (!existsSync(readme)) continue;
    mkdirSync(join(fixturesDest, name), { recursive: true });
    link(readme, join(fixturesDest, name, "README.md"));
  }

  mirrorDir(
    join(source, "validation"),
    join(root, "validation"),
    (name) => options.hideScoreboard === true && name === "scoreboard.json",
  );
  mirrorDir(
    join(source, "packages"),
    join(root, "packages"),
    (name) => options.hideEngine === true && name === "engine",
  );

  let cleaned = false;
  return {
    root,
    writeFile: (relativePath, content) => {
      const full = join(root, relativePath);
      const parent = full.slice(0, full.lastIndexOf("/"));
      mkdirSync(parent, { recursive: true });
      writeFileSync(full, content);
    },
    cleanup: () => {
      if (cleaned) return;
      cleaned = true;
      // Symlinks are removed, never followed, so the real repository is untouched.
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/** Connects the in-memory harness to a filtered repository and cleans both up on close. */
export async function connectFilteredHarness(
  options: FilteredRepoOptions = {},
  tools: readonly ToolDefinition[] = [],
): Promise<TestHarness & { repo: FilteredRepo }> {
  const repo = createFilteredRepo(options);
  try {
    const harness = await connectHarness(tools, repo.root);
    return {
      ...harness,
      repo,
      close: async () => {
        try {
          await harness.close();
        } finally {
          repo.cleanup();
        }
      },
    };
  } catch (error) {
    repo.cleanup();
    throw error;
  }
}
