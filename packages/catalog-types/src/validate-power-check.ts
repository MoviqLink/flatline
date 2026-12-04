type Row = Record<string, unknown>;
const record = (x: unknown): x is Row => typeof x === "object" && x !== null && !Array.isArray(x);

export function invalidPowerCheck(check: unknown): string | null {
  if (!record(check)) return "";
  if (typeof check["fresh"] !== "boolean") return ".fresh";
  for (const key of ["demand", "generation", "evidence"]) {
    const row = check[key];
    if (row === null) continue;
    if (!record(row)) return "." + key;
    for (const field of ["sourceId", "label", "url"])
      if (typeof row[field] !== "string" || row[field] === "") return "." + key + "." + field;
    if (!String(row["url"]).startsWith("https://")) return "." + key + ".url";
    if (row["scope"] !== "country") return "." + key + ".scope";
    if (!["demand", "generation"].includes(String(row["signal"]))) return "." + key + ".signal";
    for (const field of ["observedAt", "intervalSeconds", "megawatts"])
      if (!Number.isFinite(row[field])) return "." + key + "." + field;
    if (row["referenceMW"] !== null && !Number.isFinite(row["referenceMW"]))
      return "." + key + ".referenceMW";
  }
  return null;
}
