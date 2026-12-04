import {
  DISTRIBUTOR_REPORT_MAX_AGE_SECONDS,
  type DistributorReport,
  type Zone,
} from "@flatline/catalog-types";
import { getJson, type FetchDeps } from "./http.ts";

export const UKPN_DATASET_URL =
  "https://ukpowernetworks.opendatasoft.com/explore/dataset/ukpn-live-faults/";
const UKPN_DATASET_API =
  "https://ukpowernetworks.opendatasoft.com/api/explore/v2.1/catalog/datasets/ukpn-live-faults";
const SOURCE_ID = "ukpn-live-faults";
const TIMEOUT_MS = 5_000;

const query = new URLSearchParams({
  select: "powercuttype,statusid,count(*) as n",
  group_by: "powercuttype,statusid",
  limit: "100",
});

function record(value: unknown): Readonly<Record<string, unknown>> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : null;
}

function datasetUpdate(body: unknown, now: number): number | null {
  const metadata = record(record(record(body)?.["metas"])?.["default"]);
  const at = metadata?.["modified"];
  if (typeof at !== "string" || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(at)) return null;
  const seconds = Math.floor(Date.parse(at) / 1000);
  return Number.isFinite(seconds) && seconds >= 0 && seconds <= now ? seconds : null;
}

function publishedCount(body: unknown): number | null {
  const response = record(body);
  const rows = response?.["results"];
  if (!Array.isArray(rows) || response?.["total_count"] !== rows.length) return null;
  let total = 0;
  for (const row of rows) {
    const fields = record(row);
    const kind = fields?.["powercuttype"];
    const status = fields?.["statusid"];
    const count = fields?.["n"];
    if (
      typeof kind !== "string" ||
      typeof status !== "number" ||
      !Number.isSafeInteger(status) ||
      typeof count !== "number" ||
      !Number.isSafeInteger(count) ||
      count < 0
    )
      return null;
    if (kind === "Unplanned" && (status === 0 || status === 1 || status === 2)) total += count;
  }
  return Number.isSafeInteger(total) ? total : null;
}

export async function collectDistributorOutages(
  deps: FetchDeps,
  zones: readonly string[],
  now: number,
): Promise<Readonly<Record<Zone, DistributorReport>>> {
  if (!zones.includes("GB")) return {};
  const request = { ...deps, timeoutMs: Math.min(deps.timeoutMs, TIMEOUT_MS) };
  const [metadata, aggregated] = await Promise.all([
    getJson(request, UKPN_DATASET_API),
    getJson(request, `${UKPN_DATASET_API}/records?${query}`),
  ]);
  const updatedAt = metadata.ok ? datasetUpdate(metadata.body, now) : null;
  const value = aggregated.ok ? publishedCount(aggregated.body) : null;
  const base = { updatedAt, datasetUrl: UKPN_DATASET_URL };
  if (value === null || updatedAt === null)
    return { GB: { ...base, status: "unavailable", openUnplanned: null } };
  if (now - updatedAt > DISTRIBUTOR_REPORT_MAX_AGE_SECONDS)
    return { GB: { ...base, status: "stale", openUnplanned: null } };
  return {
    GB: {
      ...base,
      status: "published",
      openUnplanned: {
        value,
        unit: "count",
        sourceId: [SOURCE_ID],
        observedAt: updatedAt,
        retrievedAt: now,
        certainty: "official",
      },
    },
  };
}
