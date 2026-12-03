// The marks of a live reading. A live bundle has kind "live", `generatedAt`, the name "Live
// reading ..." and no verified account (no source, no quote, no verified onset). A recorded or
// simulated bundle has none of these marks. First failing path wins; never throws.
export const LIVE_NAME_PREFIX = "Live reading";

const isRec = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

function liveFails(b: Record<string, unknown>): string | null {
  const g = b["generatedAt"];
  if (typeof g !== "string" || Number.isNaN(Date.parse(g))) return "generatedAt";
  const name = b["name"];
  if (typeof name !== "string" || !name.startsWith(LIVE_NAME_PREFIX)) return "name";
  const a = b["verifiedAccount"];
  if (!isRec(a)) return "verifiedAccount";
  if (a["verdict"] !== "no-precise-source") return "verifiedAccount.verdict";
  for (const k of ["sourceGrade", "sourceUrl", "quote", "localTime", "verifiedOnsetUtc"]) {
    if (a[k] !== null) return `verifiedAccount.${k}`;
  }
  return null;
}

/** The path of the first live mark that does not match the kind, or null. */
export function checkLiveMarks(b: Record<string, unknown>): string | null {
  if (b["kind"] === "live") return liveFails(b);
  if (b["generatedAt"] !== undefined) return "generatedAt";
  const name = b["name"];
  if (typeof name === "string" && name.startsWith(LIVE_NAME_PREFIX)) return "name";
  return null;
}
