// A fake file system for the tests of `npm run validate`. Nothing is read from disk.
import type { FixtureFs } from "./fixture-discovery.ts";

/** A fake file system over a set of paths, with parsed JSON for the files that may be read. */
export function fakeFs(
  paths: readonly string[],
  json: Readonly<Record<string, unknown>> = {},
): FixtureFs {
  const set = new Set(paths);
  return {
    exists: (p) => set.has(p) || [...set].some((s) => s.startsWith(`${p}/`)),
    list: (dir) => [
      ...new Set(
        [...set]
          .filter((s) => s.startsWith(`${dir}/`))
          .map((s) => s.slice(dir.length + 1).split("/")[0] ?? ""),
      ),
    ],
    readJson: (p) => {
      if (!(p in json)) throw new Error(`unreadable ${p}`);
      return json[p];
    },
  };
}
