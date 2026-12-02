// The Witness_Descriptors of one detector window, from the registry of `@flatline/adapters`.
// Block, detects, feedsAttribution and baselineSlot come from the Family declarations; the
// signals, the evidence flags, the served zones, the credit lines and the maximum ages come from
// the registry entries. Only the Families that have a source in this window are declared.
import { FAMILY_DECLARATIONS, WITNESS_REGISTRY } from "@flatline/adapters";
import type { FamilyId, RegistryEntry } from "@flatline/adapters";
import type { ZoneSignal, ZoneWitness } from "@flatline/engine";

/** The ids of the registry entries that give data to this window. */
export type SourceId = RegistryEntry["id"];

const FAMILY_TYPE: Readonly<Record<FamilyId, ZoneWitness["type"]>> = {
  "ripe-atlas-probes": "device",
  "ioda-active-probing": "level",
  "ioda-telescope": "level",
  "ioda-search-traffic": "level",
  routing: "routes",
  "citizen-sensors": "heartbeat",
  radio: "heartbeat",
  grid: "level",
  "grid-frequency": "level",
};

/**
 * The evidence flag the engine follows. The registry sets it for the demand series of the grid
 * Family only, because inside that Family generation is shown and not weighed (Decision 42). The
 * other level Families have no signal to hold back, so each of their registered signals is
 * followed. Frequency is followed with its two-sided evidence (Decision 43); it detects nothing.
 */
function signalsOf(family: FamilyId, sources: readonly RegistryEntry[]): ZoneSignal[] {
  const out = new Map<string, ZoneSignal>();
  for (const entry of sources) {
    for (const s of entry.signals) {
      if (s.family !== family) continue;
      if (family === "grid-frequency")
        out.set(s.signal, { signal: s.signal, evidence: true, twoSided: true });
      else if (family === "grid") out.set(s.signal, { signal: s.signal, evidence: s.evidence });
      else out.set(s.signal, { signal: s.signal, evidence: true });
    }
  }
  return [...out.values()].sort((a, b) => (a.signal < b.signal ? -1 : 1));
}

/** Registry entries by id, for the ids given. */
function entriesOf(ids: readonly SourceId[]): RegistryEntry[] {
  return WITNESS_REGISTRY.filter((e) => ids.includes(e.id));
}

/** The descriptor of one Family fed by `ids`, or null when no entry feeds it. */
export function descriptorFor(family: FamilyId, ids: readonly SourceId[]): ZoneWitness | null {
  const entries = entriesOf(ids).filter((e) => e.signals.some((s) => s.family === family));
  if (entries.length === 0) return null;
  const declaration = FAMILY_DECLARATIONS[family];
  const type = FAMILY_TYPE[family];
  const served = entries.flatMap((e) =>
    e.signals.filter((s) => s.family === family).flatMap((s) => s.servesZones ?? []),
  );
  const base = {
    family,
    block: declaration.block,
    detects: declaration.detects,
    feedsAttribution: declaration.feedsAttribution,
    sourceIds: entries.map((e) => e.id).sort(),
    maxAgeSeconds: Math.max(...entries.map((e) => e.maxAgeSeconds)),
    creditLine: [...new Set(entries.map((e) => e.creditLine))].sort().join("; "),
    type,
  };
  const withSlot =
    declaration.baselineSlot === undefined
      ? base
      : { ...base, baselineSlot: declaration.baselineSlot };
  if (type === "level") {
    const signals = signalsOf(family, entries);
    return served.length > 0
      ? { ...withSlot, signals, servedZones: [...new Set(served)].sort() }
      : { ...withSlot, signals };
  }
  return withSlot;
}

/** Every Family that `ids` can feed, in Family order. */
export function descriptorsFor(ids: readonly SourceId[]): ZoneWitness[] {
  const families = Object.keys(FAMILY_DECLARATIONS) as FamilyId[];
  return families.flatMap((f) => {
    const d = descriptorFor(f, ids);
    return d === null ? [] : [d];
  });
}

/** The Block map of the Scoreboard (Requirement 26.17, 21.12). */
export function blockMap(): Record<
  string,
  { block: string; detects: boolean; feedsAttribution: boolean }
> {
  return Object.fromEntries(
    Object.entries(FAMILY_DECLARATIONS).map(([f, d]) => [
      f,
      { block: d.block, detects: d.detects, feedsAttribution: d.feedsAttribution },
    ]),
  );
}
