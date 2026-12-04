type Row = Readonly<Record<string, unknown>>;
const isRow = (x: unknown): x is Row => typeof x === "object" && x !== null && !Array.isArray(x);
const rows = (x: unknown): Row[] => (Array.isArray(x) ? x.filter(isRow) : []);
const number = (x: unknown): number | null =>
  typeof x === "number" && Number.isFinite(x) ? x : null;

function openLicense(body: Row): boolean {
  const license = body["license"];
  return (
    license == null ||
    (typeof license === "string" &&
      /^(CC BY 4\.0\b|https:\/\/creativecommons.org\/licenses\/by\/4\.0\/?$)/i.test(license))
  );
}

export function ecResponse(body: unknown, endpoint: string, country: string): Row | null {
  if (
    !isRow(body) ||
    !openLicense(body) ||
    body["endpoint"] !== endpoint ||
    body["country"] !== country ||
    !Array.isArray(body["data"]) ||
    !Array.isArray(body["series"])
  )
    return null;
  return body;
}

/** Adapt v2 public power to the same MW series the detector's existing adapter reads. */
export function reshapePublicPower(body: unknown, country: string): unknown {
  if (isRow(body) && "unix_seconds" in body && openLicense(body)) return body;
  const response = ecResponse(body, "public_power", country);
  if (response === null) return null;
  const samples = new Map<number, Row>();
  for (const row of rows(response["data"])) {
    const time = row["timestamp"];
    const t =
      typeof time === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(time) ? Date.parse(time) / 1000 : NaN;
    if (Number.isInteger(t) && isRow(row["values"])) samples.set(t, row["values"]);
  }
  const unix_seconds = [...samples.keys()].sort((a, b) => a - b);
  const production_types = rows(response["series"]).flatMap((series) => {
    const [id, name, unit] = [series["id"], series["name"], series["unit"] ?? response["unit"]];
    if (typeof id !== "string" || typeof name !== "string" || unit !== "MW") return [];
    return [{ name, data: unix_seconds.map((t) => number(samples.get(t)?.[id])) }];
  });
  const minutes = number(response["interval_minutes"]);
  return {
    unix_seconds,
    production_types,
    intervalSeconds: minutes === null ? null : minutes * 60,
  };
}
