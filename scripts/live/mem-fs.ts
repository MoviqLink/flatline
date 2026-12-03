// A FixtureFs over payloads held in memory, so that the loaders of `npm run validate` read what
// was just fetched. Nothing here touches the disk; payloads of sources that may not be stored
// live only for the run.
import type { FixtureFs } from "../validate/fixture-discovery.ts";

export function memFs(files: Readonly<Record<string, unknown>>): FixtureFs {
  return {
    exists: (p) => Object.hasOwn(files, p),
    list: (dir) => {
      const prefix = `${dir}/`;
      const names = Object.keys(files)
        .filter((p) => p.startsWith(prefix))
        .map((p) => p.slice(prefix.length).split("/")[0] as string);
      return [...new Set(names)].sort();
    },
    readJson: (p) => {
      if (!Object.hasOwn(files, p)) throw new Error(`absent ${p}`);
      return files[p];
    },
  };
}
