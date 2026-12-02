// Test helper: reads a file of this folder as text. Vitest blanks CSS imports, so tests read from disk.
import { readFileSync } from "node:fs";

export function readSource(name: string): string {
  return readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
}
