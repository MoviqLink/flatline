/**
 * A credit line never shows a placeholder: "Last updated <date>" is cut, "<year>" is the year of
 * the figure where its time (`at`, epoch seconds) is known, and any other <...> is dropped.
 */
export function shownCredit(line: string, at?: number): string {
  const year = at === undefined || !Number.isFinite(at) ? "" : new Date(at * 1000).getUTCFullYear();
  return line
    .replace(/\s*Last updated\s*<[^>]*>/i, "")
    .replace(/<year>/g, String(year))
    .replace(/<[^>]*>/g, "")
    .trim();
}
