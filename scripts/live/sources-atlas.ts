// RIPE Atlas: the connection log of the window (docs/SOURCES.md) and, per watched country, the
// probe list. The daily archive is bzip2 and Node has no reader for it, so the probe list is the
// live probes endpoint filtered by country, reshaped into the archive's own field names.
import { Collector, getJson } from "./http.ts";
import type { FetchDeps, SourceResult } from "./http.ts";
import type { LiveWindow } from "./fetch-window.ts";
import { LIVE_EVENT } from "./to-build-input.ts";

const BASE = "https://atlas.ripe.net/api/v2";
const MAX_PAGES = 12;
const DIR = `fixtures/ripe-atlas/${LIVE_EVENT}`;

interface LiveProbe {
  id?: unknown;
  country_code?: unknown;
  asn_v4?: unknown;
  status?: { name?: unknown } | null;
  geometry?: { type?: unknown; coordinates?: unknown } | null;
  is_anchor?: unknown;
}

/** [longitude, latitude] of a GeoJSON point; nothing for any other geometry. */
function positionOf(p: LiveProbe): { latitude?: unknown; longitude?: unknown } {
  const c = p.geometry?.coordinates;
  if (p.geometry?.type !== "Point" || !Array.isArray(c)) return {};
  return { latitude: c[1], longitude: c[0] };
}

const asArchiveObject = (p: LiveProbe): Record<string, unknown> => ({
  id: p.id,
  country_code: p.country_code,
  asn_v4: p.asn_v4,
  status_name: p.status?.name,
  ...positionOf(p),
  is_anchor: p.is_anchor,
});

async function probesOf(deps: FetchDeps, cc: string): Promise<LiveProbe[] | string> {
  const out: LiveProbe[] = [];
  let url: string | null = `${BASE}/probes/?country_code=${cc}&page_size=500`;
  for (let i = 0; i < MAX_PAGES && url !== null; i++) {
    const got = await getJson(deps, url);
    if (!got.ok) return `${cc} probes: ${got.reason}`;
    const page = got.body as { results?: unknown; next?: unknown };
    if (!Array.isArray(page.results)) return `${cc} probes: unexpected shape`;
    out.push(...(page.results as LiveProbe[]));
    url = typeof page.next === "string" ? page.next : null;
  }
  return out;
}

export async function fetchAtlas(
  deps: FetchDeps,
  zones: readonly string[],
  window: LiveWindow,
): Promise<SourceResult> {
  const c = new Collector("ripe-atlas");
  const log = `${BASE}/measurements/7000/results/?start=${String(window.start)}&stop=${String(window.end)}&format=json`;
  await c.take(deps, log, `${DIR}/connections.json.gz`, "connection log");
  const objects: Record<string, unknown>[] = [];
  const failures: string[] = [];
  for (const cc of zones) {
    const got = await probesOf(deps, cc);
    if (typeof got === "string") failures.push(got);
    else objects.push(...got.map(asArchiveObject));
  }
  const base = c.result();
  const files = {
    ...base.files,
    [`${DIR}/probes.json.gz`]: { meta: { source: "probes api" }, objects },
  };
  const note = [base.note, ...failures].filter((x) => x !== null && x !== "").join("; ");
  const answered = base.answered && objects.length > 0;
  // Without both files the loaders give the witness nothing, and it is named as missing.
  return {
    id: "ripe-atlas",
    answered,
    files: answered ? files : {},
    note: note === "" ? null : note,
  };
}
