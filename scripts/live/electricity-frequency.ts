import type { Fact } from "@flatline/catalog-types";
import { energyChartsFrequencyZones } from "./energy-charts-coverage.ts";
import type { SourceResult } from "./http.ts";
import { LIVE_EVENT } from "./to-build-input.ts";

export const ELEXON_FREQUENCY_PATH = "live-context/elexon-frequency";

function latest(samples: readonly (readonly [unknown, unknown])[], until: number) {
  let top: { at: number; value: number } | null = null;
  for (const [t, value] of samples) {
    if (
      typeof t === "number" &&
      Number.isInteger(t) &&
      t <= until &&
      typeof value === "number" &&
      Number.isFinite(value) &&
      (top === null || t > top.at)
    ) {
      top = { at: t, value };
    }
  }
  return top;
}

function continental(body: unknown, until: number) {
  const b = body as { unix_seconds?: unknown; data?: unknown } | null;
  if (!Array.isArray(b?.unix_seconds) || !Array.isArray(b.data)) return null;
  const times = b.unix_seconds as unknown[];
  const values = b.data as unknown[];
  return latest(
    times.map((t, i) => [t, values[i]]),
    until,
  );
}

function british(body: unknown, until: number) {
  const b = body as { data?: unknown } | null;
  if (!Array.isArray(b?.data)) return null;
  const samples = (b.data as unknown[]).map((x) => {
    const row = x as { measurementTime?: unknown; frequency?: unknown } | null;
    const t = row?.measurementTime;
    return [typeof t === "string" ? Date.parse(t) / 1000 : NaN, row?.frequency] as const;
  });
  return latest(samples, until);
}

export function frequencyOf(
  zone: string,
  results: readonly SourceResult[],
  until: number,
  now: number,
): Fact | undefined {
  const id = zone === "GB" ? "elexon" : "energy-charts";
  if (id === "energy-charts" && energyChartsFrequencyZones([zone]).length === 0) return;
  const source = results.find((r) => r.id === id);
  const recent =
    id === "elexon"
      ? british(source?.files[ELEXON_FREQUENCY_PATH], until)
      : continental(source?.files[`fixtures/energy-charts/${LIVE_EVENT}/frequency.json`], until);
  if (recent === null) return;
  return {
    value: recent.value,
    unit: "hertz",
    sourceId: [id],
    observedAt: recent.at,
    retrievedAt: now,
    certainty: "measured",
  };
}
