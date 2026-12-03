// The real file system as a FixtureFs, rooted at the repository, and a view of it that hides some
// fixture folders (to build as if the git-ignored fixtures were absent).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import type { FixtureFs } from "../validate/fixture-discovery.ts";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

export function nodeFs(root: string = ROOT): FixtureFs {
  const at = (p: string): string => join(root, p);
  return {
    exists: (p) => existsSync(at(p)),
    list: (dir) => {
      try {
        return readdirSync(at(dir)).sort();
      } catch {
        return [];
      }
    },
    readJson: (p) => {
      const bytes = readFileSync(at(p));
      return JSON.parse(
        (p.endsWith(".gz") ? gunzipSync(bytes) : bytes).toString("utf8"),
      ) as unknown;
    },
  };
}

/** `fs` with every path under one of `hidden` (for example "fixtures/ioda") absent. */
export function hiding(fs: FixtureFs, hidden: readonly string[]): FixtureFs {
  const gone = (p: string): boolean => hidden.some((h) => p === h || p.startsWith(`${h}/`));
  return {
    exists: (p) => !gone(p) && fs.exists(p),
    list: (dir) => (gone(dir) ? [] : fs.list(dir)),
    readJson: (p) => {
      if (gone(p)) throw new Error(`hidden ${p}`);
      return fs.readJson(p);
    },
  };
}
