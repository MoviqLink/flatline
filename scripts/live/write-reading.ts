// The only file of the live reading that writes to the disk. It writes text and images that are already
// computed, under one output folder, and removes what an earlier reading left there, so that a
// zone dropped from the watch list leaves no stale page.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";

const PARTS = ["live", "api", "lite"] as const;

export function writeReading(
  outDir: string,
  files: ReadonlyMap<string, string | Uint8Array>,
): void {
  const root = resolve(outDir);
  for (const p of PARTS) rmSync(join(root, p), { recursive: true, force: true });
  for (const [path, text] of files) {
    const target = resolve(root, path);
    if (!target.startsWith(root + sep)) throw new Error(`refusing to write ${path}`);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
}
