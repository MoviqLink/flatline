import type { Fact } from "./types.js";

export const DISTRIBUTOR_REPORT_MAX_AGE_SECONDS = 45 * 60;

export interface DistributorReport {
  readonly status: "published" | "stale" | "unavailable";
  /** Distributor's update time for the dataset, in UTC epoch seconds. */
  readonly updatedAt: number | null;
  readonly openUnplanned: Fact | null;
  readonly datasetUrl: string;
}
