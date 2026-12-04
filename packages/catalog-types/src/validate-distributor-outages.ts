import { DISTRIBUTOR_REPORT_MAX_AGE_SECONDS } from "./distributor-outages.js";

type RecordValue = Readonly<Record<string, unknown>>;

function object(value: unknown): RecordValue | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as RecordValue)
    : null;
}

function epoch(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function sourceLink(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

/** First invalid field below a country entry; a successful count can be zero. */
export function invalidDistributorReport(value: unknown): string | null {
  const report = object(value);
  if (report === null) return "";
  if (!sourceLink(report["datasetUrl"])) return "datasetUrl";
  const updatedAt = report["updatedAt"];
  if (updatedAt !== null && !epoch(updatedAt)) return "updatedAt";
  const status = report["status"];
  if (status === "unavailable") return report["openUnplanned"] === null ? null : "openUnplanned";
  if (status !== "published" && status !== "stale") return "status";
  if (!epoch(updatedAt)) return "updatedAt";
  if (status === "stale") return report["openUnplanned"] === null ? null : "openUnplanned";

  const count = object(report["openUnplanned"]);
  if (count === null) return "openUnplanned";
  if (!epoch(count["value"])) return "openUnplanned.value";
  if (count["unit"] !== "count") return "openUnplanned.unit";
  const source = count["sourceId"];
  if (
    !Array.isArray(source) ||
    source.length !== 1 ||
    typeof source[0] !== "string" ||
    source[0] === ""
  )
    return "openUnplanned.sourceId";
  if (count["observedAt"] !== updatedAt) return "openUnplanned.observedAt";
  const got = count["retrievedAt"];
  if (!epoch(got) || got < updatedAt || got - updatedAt > DISTRIBUTOR_REPORT_MAX_AGE_SECONDS)
    return "openUnplanned.retrievedAt";
  if (count["certainty"] !== "official") return "openUnplanned.certainty";
  return null;
}
