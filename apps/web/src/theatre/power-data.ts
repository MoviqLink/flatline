import type { FetchLike } from "../data/loaders.js";

export type PowerSource = "ree" | "energy-charts" | "simulation";
export type PowerSample = readonly [epoch: number, megawatts: number | null];

export interface PowerSeries {
  readonly metric: "demand" | "generation";
  readonly source: PowerSource;
  readonly cadence: number;
  readonly updatedAt?: string;
  readonly points: readonly PowerSample[];
}

export type ReplayPower = Readonly<Record<string, readonly PowerSeries[]>>;

export const powerUrl = (id: string): string => `/replay-power/${id}.json`;

const isSample = (x: unknown): x is PowerSample =>
  Array.isArray(x) &&
  x.length === 2 &&
  Number.isFinite(x[0]) &&
  (x[1] === null || Number.isFinite(x[1]));

function isSeries(input: unknown): input is PowerSeries {
  if (typeof input !== "object" || input === null) return false;
  const s = input as Partial<PowerSeries>;
  return (
    (s.metric === "demand" || s.metric === "generation") &&
    (s.source === "ree" || s.source === "energy-charts" || s.source === "simulation") &&
    typeof s.cadence === "number" &&
    Number.isFinite(s.cadence) &&
    s.cadence > 0 &&
    (s.updatedAt === undefined || typeof s.updatedAt === "string") &&
    Array.isArray(s.points) &&
    s.points.every(isSample)
  );
}

export async function loadReplayPower(id: string, fetchImpl: FetchLike): Promise<ReplayPower> {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) return {};
  try {
    const response = await fetchImpl(powerUrl(id));
    if (!response.ok) return {};
    const body = (await response.json()) as { eventId?: unknown; zones?: unknown } | null;
    if (body?.eventId !== id || typeof body.zones !== "object" || body.zones === null) return {};
    return Object.fromEntries(
      Object.entries(body.zones).filter(
        ([code, rows]) => /^[A-Z]{2}$/.test(code) && Array.isArray(rows) && rows.every(isSeries),
      ),
    );
  } catch {
    return {};
  }
}

/** Show only an actual sample from this source's interval, including a missing published value. */
export function sampleAt(series: PowerSeries, bin: number): PowerSample | undefined {
  for (let i = series.points.length - 1; i >= 0; i--) {
    const point = series.points[i];
    if (point !== undefined && point[0] <= bin) {
      return bin - point[0] < series.cadence ? point : undefined;
    }
  }
  return undefined;
}
