type Labels = { readonly en: string; readonly es: string };
type Metric = { readonly metric: Labels; readonly value: number };
type SourceCount = {
  readonly id: string;
  readonly name: string;
  readonly scope: Labels;
  readonly counts: readonly Metric[];
  readonly asOf?: string;
};
export type ConnectivityReading = Metric & {
  readonly id: string;
  readonly source: string;
  readonly observedAt: string;
};
export type NationalMaterial = {
  readonly sourceReview?: { readonly date: string; readonly rows: readonly SourceCount[] };
  readonly connectivity: readonly ConnectivityReading[];
  readonly countryCode: string;
};

const text = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 320;
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const labels = (value: unknown): value is Labels =>
  object(value) && text(value.en) && text(value.es);
const date = (value: unknown): value is string => text(value) && Number.isFinite(Date.parse(value));
const metric = (value: unknown): value is Metric =>
  object(value) &&
  labels(value.metric) &&
  typeof value.value === "number" &&
  Number.isSafeInteger(value.value) &&
  value.value >= 0;
const source = (value: unknown): value is SourceCount =>
  object(value) &&
  text(value.id) &&
  text(value.name) &&
  labels(value.scope) &&
  Array.isArray(value.counts) &&
  value.counts.length > 0 &&
  value.counts.every(metric) &&
  (value.asOf === undefined || date(value.asOf));
const observation = (value: unknown): value is ConnectivityReading =>
  object(value) &&
  text(value.id) &&
  text(value.source) &&
  labels(value.metric) &&
  date(value.observedAt) &&
  typeof value.value === "number" &&
  Number.isFinite(value.value) &&
  value.value >= 0;

export function readNationalMaterial(value: unknown, zone: string): NationalMaterial | null {
  if (!object(value) || value.schemaVersion !== 1 || value.countryCode !== zone) return null;
  const connectivity = Array.isArray(value.connectivity)
    ? value.connectivity.filter(observation)
    : [];
  const sourceReview =
    date(value.researchedOn) &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.researchedOn) &&
    Array.isArray(value.sources) &&
    value.sources.length > 0 &&
    value.sources.every(source)
      ? { date: value.researchedOn, rows: value.sources }
      : undefined;
  if (sourceReview === undefined && connectivity.length === 0) return null;
  return {
    countryCode: zone,
    connectivity,
    ...(sourceReview === undefined ? {} : { sourceReview }),
  };
}
