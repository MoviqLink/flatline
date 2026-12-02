// Checks on docs/METHOD.md (Requirements 29, 33.2 and 35). Pure functions over text and parsed
// JSON, so the test can also run them on documents that are wrong on purpose.
//
// The document is prose that cites generated figures by file and field. It must not type a
// number that the scoreboard computes. Mathematical constants and the names of formulas sit in
// code spans and code blocks, which are not scanned for numbers. Decision ids (D44), piece
// numbers ("piece 6") and requirement numbers are identifiers and are not figures.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const FENCE = /```[\s\S]*?```/g;
const INLINE_CODE = /`[^`\n]*`/g;
const PIECE_REFERENCE = /\b[Pp]ieces?\s+\d+(?:\s*(?:,|and)\s*\d+)*/g;
const NUMBER = /(?<![A-Za-z0-9_.])\d[\d,]*(?:\.\d+)?(?![A-Za-z0-9_])/g;

/** The prose of the document: no code blocks, no code spans, no piece references. */
export function proseWithoutCode(doc: string): string {
  return doc.replace(FENCE, " ").replace(INLINE_CODE, " ").replace(PIECE_REFERENCE, " ");
}

/** Every finite number held by a leaf of the scoreboard. */
export function scoreboardNumbers(scoreboard: Json): number[] {
  const found: number[] = [];
  const walk = (node: Json): void => {
    if (typeof node === "number") {
      if (Number.isFinite(node)) found.push(node);
    } else if (Array.isArray(node)) {
      node.forEach(walk);
    } else if (node !== null && typeof node === "object") {
      Object.values(node).forEach(walk);
    }
  };
  walk(scoreboard);
  return found;
}

function decimals(token: string): number {
  const dot = token.indexOf(".");
  return dot < 0 ? 0 : token.length - dot - 1;
}

/** Numbers typed in the prose that equal a scoreboard number, or its rounding to the same digits. */
export function typedScoreboardNumbers(
  doc: string,
  scoreboard: Json,
  allowed: readonly string[] = [],
): string[] {
  const numbers = scoreboardNumbers(scoreboard);
  const hits = new Set<string>();
  for (const match of proseWithoutCode(doc).matchAll(NUMBER)) {
    const token = match[0];
    if (allowed.includes(token)) continue;
    const typed = Number(token.replaceAll(",", ""));
    const digits = decimals(token.replaceAll(",", ""));
    const same = numbers.some(
      (n) => n === typed || (digits > 0 && Number(n.toFixed(digits)) === typed),
    );
    if (same) hits.add(token);
  }
  return [...hits];
}

const POWER_WORDS = /\b(power outage|blackout)/i;
const NON_ELECTRICAL =
  /(internet[ _-]?(only|disruption)|undetermined|non-electrical|not electrical)/i;

/** Sentences that use a word for a power failure and also speak of a kind that is not electrical. */
export function powerWordsInNonElectricalSentences(doc: string): string[] {
  const text = doc.replace(FENCE, " ");
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => POWER_WORDS.test(s) && NON_ELECTRICAL.test(s));
}

/** Every `file#field.path` citation in the document. */
export function citations(doc: string): { file: string; path: string }[] {
  const out: { file: string; path: string }[] = [];
  for (const m of doc.matchAll(/`([\w./-]+\.json)#([^`\s]+)`/g)) {
    out.push({ file: m[1] as string, path: m[2] as string });
  }
  return out;
}

/** Follows a dotted path. A key may itself contain dots, so every split is tried. */
export function resolvePath(root: Json, path: string): boolean {
  if (path === "") return true;
  if (root === null || typeof root !== "object" || Array.isArray(root)) return false;
  const keys = Object.keys(root);
  for (const key of keys) {
    if (path === key) return true;
    if (path.startsWith(`${key}.`)) {
      if (resolvePath((root as { [k: string]: Json })[key] as Json, path.slice(key.length + 1))) {
        return true;
      }
    }
  }
  return false;
}

/** Rows of the form "| `name` | kind | ... |" as a map from name to kind. */
export function settingKindRows(doc: string): Map<string, string> {
  const rows = new Map<string, string>();
  for (const m of doc.matchAll(/^\|\s*`([^`]+)`\s*\|\s*(derived|measured|assumption)\s*\|/gm)) {
    rows.set(m[1] as string, m[2] as string);
  }
  return rows;
}

/** Names listed as bullets under the heading "The assumptions together", in order. */
export function assumptionBullets(doc: string): string[] {
  const start = doc.indexOf("### The assumptions together");
  if (start < 0) return [];
  const rest = doc.slice(start);
  const next = rest.indexOf("\n## ", 1);
  const section = next < 0 ? rest : rest.slice(0, next);
  return [...section.matchAll(/^- `([^`]+)`\s*$/gm)].map((m) => m[1] as string);
}
