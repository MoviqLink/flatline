// Test support: the figures of `SCOREBOARD.md` and the check that each one is in `scoreboard.json`.
// A figure is a number of the text outside code spans, dates, headings and the fixed words that
// name a window or a confidence level. It is found when the JSON holds the same number (compared
// at the number of decimals the text prints) or an array of that length.

/** Numbers of the text that carry a figure. */
export function figuresOf(markdown: string): string[] {
  const text = markdown
    .split("\n")
    .filter((l) => !l.startsWith("<!--") && !/^- `.*\/` /.test(l))
    .map((l) => l.replace(/^#+ \d+\. /, "## "))
    .join("\n")
    .replace(/`[^`]*`/g, "")
    .replace(/\d{4}-\d\d-\d\dT[\d:.]+Z?/g, "")
    .replace(/95 %|1,000|\(0, 1, 2, 3 or more\)|30, 60, 90 min|weeks 2 and 3|[Ww]eek 1/g, "");
  return text.match(/(?<![\w.])-?\d+(?:\.\d+)?(?![\w])/g) ?? [];
}

interface Pool {
  readonly nums: number[];
  readonly lengths: Set<number>;
}

function collect(json: unknown, out: Pool): void {
  if (typeof json === "number") out.nums.push(json);
  else if (Array.isArray(json)) {
    out.lengths.add(json.length);
    for (const x of json) collect(x, out);
  } else if (typeof json === "object" && json !== null) {
    for (const x of Object.values(json)) collect(x, out);
  }
}

/** The figures of the Markdown that the JSON does not hold; empty means every figure is there. */
export function figuresMissingFrom(markdown: string, json: string): string[] {
  const pool: Pool = { nums: [], lengths: new Set<number>() };
  collect(JSON.parse(json), pool);
  return figuresOf(markdown).filter((token) => {
    const t = Number(token);
    const decimals = token.includes(".") ? (token.split(".")[1] ?? "").length : 0;
    if (decimals === 0) return !(pool.nums.includes(t) || pool.lengths.has(t));
    return !pool.nums.some((n) => Math.abs(n - t) <= 0.5 * 10 ** -decimals + 1e-9);
  });
}
