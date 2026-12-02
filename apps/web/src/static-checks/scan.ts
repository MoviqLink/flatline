// Pure helpers of the static scans: list the files, strip comments, find matches.
// The only file-system code is `listSourceFiles` and `listBuiltFiles`; every rule works on plain strings.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";

export interface SourceFile {
  /** Path relative to apps/web, with forward slashes. */
  readonly path: string;
  readonly text: string;
}

export interface Finding {
  readonly path: string;
  readonly line: number;
  readonly match: string;
}

const WEB_ROOT = new URL("../../", import.meta.url);
const TEXT_EXTENSIONS = /\.(?:ts|tsx|css|html|json|svg|js|mjs)$/;

function walk(dir: URL, relative: string, out: SourceFile[]): void {
  for (const name of readdirSync(dir).sort()) {
    const child = new URL(name, dir);
    const rel = `${relative}${name}`;
    if (statSync(child).isDirectory()) walk(new URL(`${name}/`, dir), `${rel}/`, out);
    else if (TEXT_EXTENSIONS.test(name)) out.push({ path: rel, text: readFileSync(child, "utf8") });
  }
}

/**
 * Every text file under apps/web/src, plus apps/web/index.html. Files of `static-checks/` are left
 * out: they hold the rules' own examples and would flag themselves.
 */
export function listSourceFiles(): SourceFile[] {
  const files: SourceFile[] = [];
  walk(new URL("src/", WEB_ROOT), "src/", files);
  files.push({ path: "index.html", text: readFileSync(new URL("index.html", WEB_ROOT), "utf8") });
  return files.filter((f) => !f.path.startsWith("src/static-checks/"));
}

/** Every text file of the built output, or null when `dist/site` does not exist. */
export function listBuiltFiles(): SourceFile[] | null {
  const dir = new URL("dist/site/", WEB_ROOT);
  if (!existsSync(dir)) return null;
  const files: SourceFile[] = [];
  walk(dir, "dist/site/", files);
  return files;
}

export const isTestFile = (path: string): boolean =>
  /\.test\.tsx?$/.test(path) || path.startsWith("src/test-support/");
export const isCss = (path: string): boolean => path.endsWith(".css");
export const isCode = (path: string): boolean => /\.tsx?$/.test(path);

/** Blank block comments, and line comments unless `lineComments` is false (CSS). Line breaks stay. Strings are kept whole. */
export function stripComments(text: string, lineComments = true): string {
  let out = "";
  let i = 0;
  let quote = "";
  while (i < text.length) {
    const c = text[i] as string;
    const next = text[i + 1];
    if (quote) {
      out += c;
      if (c === "\\") out += text[++i] ?? "";
      else if (c === quote) quote = "";
      i += 1;
    } else if (c === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end < 0 ? text.length : end + 2;
      out += text.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop;
    } else if (lineComments && c === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") {
        out += " ";
        i += 1;
      }
    } else {
      if (c === '"' || c === "'" || c === "`") quote = c;
      out += c;
      i += 1;
    }
  }
  return out;
}

/** Every match of `pattern` in `text`, with its line. `file` only names the path. */
export function findAll(file: SourceFile, pattern: RegExp, text: string = file.text): Finding[] {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const found: Finding[] = [];
  for (const m of text.matchAll(new RegExp(pattern.source, flags))) {
    const line = text.slice(0, m.index ?? 0).split("\n").length;
    found.push({ path: file.path, line, match: m[0] });
  }
  return found;
}

export const describeFindings = (findings: readonly Finding[]): string =>
  findings.map((f) => `${f.path}:${f.line} ${f.match}`).join("\n");
