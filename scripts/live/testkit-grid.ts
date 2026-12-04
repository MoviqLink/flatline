// TEST SUPPORT. Recorded-looking answers of the two grid sources. Nothing here reaches a network.
import { liveWindow } from "./fetch-window.ts";

/** The energy-charts `public_power` answer: load and generation in MW every 15 minutes. */
export function publicPower(now: number, dipFromBin: number | null): unknown {
  const w = liveWindow(now);
  const t = Array.from({ length: 32 }, (_, i) => w.start + i * 900);
  const load = t.map((_, i) => {
    const base = 28_000 + 4000 * Math.sin((i / 32) * Math.PI);
    return dipFromBin !== null && i * 3 >= dipFromBin ? Math.round(base * 0.55) : Math.round(base);
  });
  const mw = (k: number): number[] => load.map((v) => Math.round(v * k));
  // Three sources of generation as parts of the load, and one series that is not generation.
  const more = { Nuclear: 0.45, "Wind onshore": 0.3, Solar: 0.2, "Battery Consumption": -0.01 };
  const types = Object.entries(more).map(([name, k]) => ({ name, data: mw(k) }));
  return { unix_seconds: t, production_types: [{ name: "Load", data: load }, ...types] };
}

/** The Red Eléctrica reply in its real shape: every 300 s over the window, in Madrid winter time. */
export function reeReply(now: number): unknown {
  const w = liveWindow(now);
  const at = (t: number): string =>
    new Date((t + 3600) * 1000).toISOString().slice(0, 19) + ".000+01:00";
  const times = Array.from({ length: 97 }, (_, i) => w.start + i * 300);
  const part = (title: string, base: number): unknown => ({
    type: title,
    id: "1",
    attributes: {
      title,
      "last-update": "2026-12-03T04:42:05.000+01:00",
      values: times.map((t, i) => ({ value: base + (i % 9) * 10, percentage: 1, datetime: at(t) })),
    },
  });
  return {
    data: {
      type: "Demanda nacional en tiempo real",
      id: "dem15",
      attributes: { title: "Demanda", "last-update": "2026-12-03T04:42:05.000+01:00" },
    },
    included: [
      part("Real", 25_100),
      part("Prevista", 25_300),
      part("Programada", 25_200),
      part("Programada total", 1),
    ],
  };
}

const utc = (t: number): string => new Date(t * 1000).toISOString().slice(0, 19);

/** Times of the rows the two operators publish in the window: every 15 and every 5 minutes. */
export function operatorTimes(now: number): { fr: number[]; gb: number[] } {
  const w = liveWindow(now);
  const from = (step: number, until: number): number[] => {
    const first = Math.ceil(w.start / step) * step;
    return Array.from(
      { length: Math.floor((until - first) / step) + 1 },
      (_, i) => first + i * step,
    );
  };
  return { fr: from(900, w.end), gb: from(300, w.lastBin) };
}

/** Megawatts of the demand in the operators' answers. */
export const OPERATOR_LOAD = { fr: 60_000, gb: 40_000 };
/** Rows of Great Britain that hold zero for every plant and only the interconnectors, when `filling`. */
export const OPERATOR_GAP = [30, 31, 32];

/**
 * The answers of RTE (through ODRE) and Elexon in their real shapes, or null for another URL.
 * `filling`: the newest row has no figures yet and the one before has only some of them, with
 * a demand of half the country, as a row can look while its operator fills it.
 */
export function operatorReply(url: string, now: number, filling: boolean): unknown {
  const { fr, gb } = operatorTimes(now);
  const age = (list: number[], i: number): number => (filling ? list.length - 1 - i : 9);
  const gap = (i: number): boolean => filling && OPERATOR_GAP.includes(i);
  if (url.includes("odre.opendatasoft.com")) {
    const full = { nucleaire: 40_000, hydraulique: "9000", eolien: 5000, solaire: 0, gaz: 4000 };
    const rest = { charbon: 0, fioul: 500, bioenergies: 1000, pompage: -300, ech_physiques: -900 };
    const battery = { destockage_batterie: 100, stockage_batterie: -20 };
    const empty = Object.fromEntries(Object.keys({ ...full, ...rest }).map((k) => [k, null]));
    const results = fr.map((t, i) => {
      const date_heure = `${utc(t)}+00:00`;
      const row = { date_heure, consommation: OPERATOR_LOAD.fr + (i % 5) * 100, ...full, ...rest };
      if (age(fr, i) === 0) return { date_heure, consommation: null, ...empty };
      if (age(fr, i) === 1) return { ...row, consommation: OPERATOR_LOAD.fr / 2, nucleaire: null };
      return { ...row, ...battery };
    });
    return { total_count: results.length, results };
  }
  if (!url.includes("data.elexon.co.uk")) return null;
  if (url.includes("/generation/outturn/summary")) {
    const fuels = { CCGT: 12_000, WIND: 14_000, NUCLEAR: 4000, BIOMASS: 2000, OCGT: 10 };
    const none = { CCGT: 0, WIND: 0, NUCLEAR: 0, BIOMASS: 0, OCGT: 0 };
    const trade = { PS: -200, INTFR: 1500, INTNED: -500 };
    const of = (i: number): Record<string, number> =>
      age(gb, i) === 0 ? { CCGT: 100 } : { ...(gap(i) ? none : fuels), ...trade };
    return gb.map((t, i) => ({
      startTime: `${utc(t)}Z`,
      settlementPeriod: 1,
      data: Object.entries(of(i)).map(([fuelType, generation]) => ({ fuelType, generation })),
    }));
  }
  const data = gb
    .map((t, i) => ({
      recordType: "VD",
      startTime: `${utc(t)}Z`,
      demand: gap(i)
        ? 1500
        : age(gb, i) === 0
          ? OPERATOR_LOAD.gb / 2
          : OPERATOR_LOAD.gb + (i % 4) * 50,
    }))
    .filter((_, i) => age(gb, i) !== 1);
  return { metadata: { datasets: ["FUELINST"] }, data };
}
