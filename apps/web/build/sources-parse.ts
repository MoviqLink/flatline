// Parses the terms table of docs/SOURCES.md. Pure.
export interface TermsRow {
  readonly source: string;
  readonly terms: string;
  readonly bindsUs: string;
  readonly creditLine: string;
}

/** Rows of the markdown table whose header starts with "| Source |". */
export function parseTermsTable(markdown: string): TermsRow[] {
  const lines = markdown.split("\n");
  const start = lines.findIndex((l) => /^\|\s*Source\s*\|/.test(l));
  if (start < 0) return [];
  const rows: TermsRow[] = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith("|")) break;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    const [source, terms, bindsUs, creditLine] = cells;
    if (source && terms && bindsUs && creditLine) rows.push({ source, terms, bindsUs, creditLine });
  }
  return rows;
}

/** Registry id to the start of the table's Source cell, and the owner's public site. */
export const SOURCE_KEYS: Readonly<
  Record<string, { readonly prefix: string; readonly ownerUrl: string }>
> = {
  "ripe-atlas": { prefix: "RIPE Atlas", ownerUrl: "https://atlas.ripe.net" },
  ioda: { prefix: "IODA", ownerUrl: "https://ioda.inetintel.cc.gatech.edu" },
  ripestat: { prefix: "RIPEstat", ownerUrl: "https://stat.ripe.net" },
  "sensor-community": { prefix: "Sensor.Community", ownerUrl: "https://sensor.community" },
  wspr: { prefix: "WSPR", ownerUrl: "https://wspr.live" },
  "energy-charts": { prefix: "energy-charts", ownerUrl: "https://energy-charts.info" },
  ree: { prefix: "Red El", ownerUrl: "https://www.ree.es" },
  rte: { prefix: "RTE / ODRE", ownerUrl: "https://odre.opendatasoft.com" },
  elexon: { prefix: "Elexon BMRS", ownerUrl: "https://bmrs.elexon.co.uk" },
};

export const STREET_SOURCE = {
  prefix: "OpenStreetMap",
  ownerUrl: "https://www.openstreetmap.org/copyright",
};

export function rowFor(id: string, rows: readonly TermsRow[]): TermsRow | undefined {
  const key = SOURCE_KEYS[id];
  return key === undefined ? undefined : rows.find((r) => r.source.startsWith(key.prefix));
}
