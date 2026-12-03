/** A credit line never shows a placeholder: "Last updated <date>" is cut, any other <...> is dropped. */
export function shownCredit(line: string): string {
  return line
    .replace(/\s*Last updated\s*<[^>]*>/i, "")
    .replace(/<[^>]*>/g, "")
    .trim();
}
