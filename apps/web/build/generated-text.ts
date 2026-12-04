// Generated text files: sources.json, credit-lines.json, method.json. Pure builders plus one writer.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  parseTermsTable,
  rowFor,
  SOURCE_KEYS,
  STREET_SOURCE,
  type TermsRow,
} from "./sources-parse.ts";

export const SCRIPT = "apps/web/build/post-build.ts";
export interface RegistryView {
  readonly id: string;
  readonly creditLine: string;
}

const header = (inputs: string[]) => ({ generatedBy: SCRIPT, inputs });

/** Registry credit lines that differ from the line parsed out of docs/SOURCES.md. */
export function creditMismatches(
  registry: readonly RegistryView[],
  rows: readonly TermsRow[],
): string[] {
  const out: string[] = [];
  for (const w of registry) {
    const row = rowFor(w.id, rows);
    if (row === undefined) out.push(`${w.id}: no row in docs/SOURCES.md`);
    else if (row.creditLine !== w.creditLine)
      out.push(`${w.id}: registry "${w.creditLine}" differs from SOURCES.md "${row.creditLine}"`);
  }
  return out;
}

export function buildSources(registry: readonly RegistryView[], rows: readonly TermsRow[]) {
  const street = rows.find((row) => row.source.startsWith(STREET_SOURCE.prefix));
  return {
    ...header(["docs/SOURCES.md", "WITNESS_REGISTRY"]),
    witnesses: [
      ...registry.map((w) => {
        const row = rowFor(w.id, rows);
        const name = row?.source.replace(/\s*\(.*\)$/, "").replace(/ API$/, "") ?? w.id;
        return {
          id: w.id,
          name,
          terms: row === undefined ? "" : `${row.terms}. ${row.bindsUs}`,
          ownerUrl: SOURCE_KEYS[w.id]?.ownerUrl ?? "",
        };
      }),
      ...(street === undefined
        ? []
        : [
            {
              id: "openstreetmap",
              name: street.source,
              terms: `${street.terms}. ${street.bindsUs}`,
              ownerUrl: STREET_SOURCE.ownerUrl,
            },
          ]),
    ],
  };
}

export function buildCreditLines(rows: readonly TermsRow[]) {
  return {
    ...header(["docs/SOURCES.md"]),
    creditLines: rows.map((r) => ({ source: r.source, creditLine: r.creditLine })),
  };
}

/** Two paragraphs: the first two plain text blocks of docs/METHOD.md, or `{ available: false }`. */
export function buildMethod(markdown: string | null) {
  const base = header(["docs/METHOD.md"]);
  if (markdown === null) return { ...base, available: false as const };
  const blocks = markdown
    .split(/\n\s*\n/)
    .map((b) => b.replace(/\s*\n\s*/g, " ").trim())
    .filter((b) => b !== "" && !/^(#|\||```|-|\*|\d+\.)/.test(b));
  if (blocks.length < 2) return { ...base, available: false as const };
  return {
    ...base,
    available: true as const,
    paragraphs: [blocks[0] as string, blocks[1] as string],
  };
}

/** Writes the three files. Throws on a credit-line mismatch. Returns plain notes. */
export function writeGeneratedText(
  repoRoot: string,
  siteDir: string,
  registry: readonly RegistryView[],
): string[] {
  const rows = parseTermsTable(readFileSync(join(repoRoot, "docs", "SOURCES.md"), "utf8"));
  const bad = creditMismatches(registry, rows);
  if (bad.length > 0) throw new Error(`Credit line check failed:\n${bad.join("\n")}`);
  const methodPath = join(repoRoot, "docs", "METHOD.md");
  const method = buildMethod(existsSync(methodPath) ? readFileSync(methodPath, "utf8") : null);
  mkdirSync(siteDir, { recursive: true });
  const put = (name: string, v: unknown) =>
    writeFileSync(join(siteDir, name), `${JSON.stringify(v, null, 2)}\n`);
  put("sources.json", buildSources(registry, rows));
  put("credit-lines.json", buildCreditLines(rows));
  put("method.json", method);
  return [
    method.available
      ? "Wrote method.json from docs/METHOD.md."
      : "docs/METHOD.md is not available: method.json says { available: false }.",
  ];
}
