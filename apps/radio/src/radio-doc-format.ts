/**
 * Small helpers of the document generator: marker comments, aligned tables, token lookup.
 * Tables are aligned the way the repository formatter aligns them, so that the generated file
 * passes the format check unchanged.
 */
import { TOKEN_LIST } from "@flatline/compact";

export const SCRIPT = "apps/radio/src/build-radio-doc.ts";

export const code = (s: string): string => `\`${s}\``;

/** A section between marker comments that name the script and its inputs. */
export function section(name: string, inputs: string, body: readonly string[]): string[] {
  return [
    `<!-- begin generated: ${name}. Script: ${SCRIPT}. Inputs: ${inputs}. -->`,
    "",
    ...body,
    "",
    `<!-- end generated: ${name} -->`,
  ];
}

/** The token as the list spells it. A missing token is a bug of this document, so it throws. */
export function tok(token: string): string {
  if (!TOKEN_LIST.some((t) => t.token === token)) throw new Error(`unknown token ${token}`);
  return token;
}

/** A Markdown table with every column padded to its widest cell. */
export function table(head: readonly string[], rows: readonly (readonly string[])[]): string[] {
  const widths = head.map((h, i) => Math.max(3, h.length, ...rows.map((r) => (r[i] ?? "").length)));
  const line = (cells: readonly string[]): string =>
    `| ${cells.map((c, i) => c.padEnd(widths[i] ?? 0)).join(" | ")} |`;
  return [line(head), line(widths.map((w) => "-".repeat(w))), ...rows.map(line)];
}
