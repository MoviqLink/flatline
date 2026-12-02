import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface MethodSection {
  title: string;
  body: string;
}

const cache = new Map<string, readonly MethodSection[]>();

/** Splits Markdown text on `## ` headings. Text before the first heading is dropped. */
export function splitSections(markdown: string): MethodSection[] {
  const sections: MethodSection[] = [];
  let current: { title: string; lines: string[] } | undefined;
  let inFence = false;
  const flush = (): void => {
    if (current) sections.push({ title: current.title, body: current.lines.join("\n").trim() });
  };
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (!inFence && line.startsWith("## ")) {
      flush();
      current = { title: line.slice(3).trim(), lines: [] };
    } else {
      current?.lines.push(line);
    }
  }
  flush();
  return sections;
}

/** Reads `reference/METHOD.md` once per repository root and caches the parsed sections. */
export function loadMethodSections(repoRoot: string): readonly MethodSection[] {
  const cached = cache.get(repoRoot);
  if (cached) return cached;
  const sections = splitSections(readFileSync(join(repoRoot, "reference", "METHOD.md"), "utf8"));
  cache.set(repoRoot, sections);
  return sections;
}

/** Finds a section by exact title, or by case-insensitive substring when no exact match exists. */
export function findMethodSection(
  sections: readonly MethodSection[],
  title: string,
): MethodSection | undefined {
  const wanted = title.trim().toLowerCase();
  return (
    sections.find((s) => s.title.toLowerCase() === wanted) ??
    sections.find((s) => s.title.toLowerCase().includes(wanted))
  );
}
