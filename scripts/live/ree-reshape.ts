// Red Eléctrica: the live reply is JSON:API; the adapter reads the recorded demand file. This pure
// file reshapes the one into the other, and writes the window in the wall-clock time of Madrid,
// which is how the API reads its start_date and end_date.
const MADRID = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** UTC epoch seconds as the wall-clock time of Madrid, "YYYY-MM-DDTHH:MM". */
export function madridWallClock(epoch: number): string {
  const p: Record<string, string> = {};
  for (const x of MADRID.formatToParts(new Date(epoch * 1000))) p[x.type] = x.value;
  return p["year"] + "-" + p["month"] + "-" + p["day"] + "T" + p["hour"] + ":" + p["minute"];
}

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

const SIGNAL_OF_TITLE: Readonly<Record<string, "real" | "forecast" | "scheduled">> = {
  Real: "real",
  Prevista: "forecast",
  Programada: "scheduled",
};

type Row = {
  timestamp: number;
  real: number | null;
  forecast: number | null;
  scheduled: number | null;
};

/** The recorded demand file from a JSON:API reply; any other shape is returned unchanged. */
export function reshapeRee(body: unknown): unknown {
  if (!isRecord(body) || !isRecord(body["data"]) || !Array.isArray(body["included"])) return body;
  const attrs = body["data"]["attributes"];
  const lastUpdate = isRecord(attrs) ? attrs["last-update"] : undefined;
  if (typeof lastUpdate !== "string") return body;
  const rows = new Map<number, Row>();
  for (const part of body["included"] as unknown[]) {
    const a = isRecord(part) ? part["attributes"] : undefined;
    const signal =
      isRecord(a) && typeof a["title"] === "string" ? SIGNAL_OF_TITLE[a["title"]] : undefined;
    if (signal === undefined || !isRecord(a) || !Array.isArray(a["values"])) continue;
    for (const v of a["values"] as unknown[]) {
      if (!isRecord(v) || typeof v["datetime"] !== "string") continue;
      const t = Date.parse(v["datetime"]) / 1000;
      if (!Number.isInteger(t)) continue;
      const row = rows.get(t) ?? { timestamp: t, real: null, forecast: null, scheduled: null };
      row[signal] = typeof v["value"] === "number" ? v["value"] : null;
      rows.set(t, row);
    }
  }
  const values = [...rows.values()].sort((x, y) => x.timestamp - y.timestamp);
  return { lastUpdate, unit: "MW", values };
}
