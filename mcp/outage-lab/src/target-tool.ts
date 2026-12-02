import { readFileSync } from "node:fs";
import { join } from "node:path";
import { corruptFixture, invalidEventId } from "./errors.ts";
import { loadEvents } from "./events.ts";
import type { MethodSection } from "./method-sections.ts";
import { findMethodSection, loadMethodSections } from "./method-sections.ts";
import { toolShapes } from "./schemas.ts";
import type { TargetArgs } from "./schemas.ts";
import type { StatisticKind } from "./tolerance.ts";
import { toleranceFor } from "./tolerance.ts";
import type { NoReference, ToolDefinition } from "./tool-types.ts";

type TargetValue = number | string | null | readonly (number | string | null)[];

/** One reference figure, flattened from the files under `reference/`. */
export interface Entry {
  event: string;
  zone: string | null;
  statistic: string;
  value: TargetValue;
  kind: StatisticKind;
  file: string;
  /** Short title used to look up the METHOD.md section, or null for hand-measured notes. */
  sectionTitle: string | null;
}

/** Integer-valued leaves that are counts and must match exactly. */
const COUNT_LEAVES: ReadonlySet<string> = new Set([
  "probesConnected",
  "peakDisconnected20min",
  "operatorsInPeak",
  "devices",
  "reportingBefore",
  "reportingAfter",
  "missingAfter",
  "windows",
  "zoneHours",
  "zones",
  "falseAlarms",
  "ofWhichInAffectedCountries",
  "week",
]);

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const SKIPPED_KEYS: ReadonlySet<string> = new Set([
  "about",
  "caveat",
  "method",
  "generated",
  "note",
  "id",
  "event",
  "country",
  "zone",
  "windowUtc",
  "assumedOnsetUtc",
  "lastUpdate",
  "affectedInEvent",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function classify(leaf: string, value: unknown): StatisticKind | undefined {
  if (Array.isArray(value)) {
    return value.every((v) => v === null || typeof v === "number" || typeof v === "string")
      ? "list"
      : undefined;
  }
  if (typeof value === "string") return ISO_TIME.test(value) ? "windowStart" : undefined;
  if (typeof value === "number") {
    return Number.isInteger(value) && COUNT_LEAVES.has(leaf) ? "count" : "number";
  }
  return value === null ? "number" : undefined;
}

function sectionFor(path: string): string | null {
  const head = path.split(".")[0] ?? "";
  if (head.startsWith("observatory")) return "Observatory statistic";
  if (head.startsWith("routing")) return "Routing statistic";
  if (head === "sensorCommunity" || head === "wspr") return "Heartbeat statistic";
  if (head === "energyCharts" || head === "redElectrica") return "Grid statistics";
  if (head === "earlierWeeks") return "Earlier-week controls";
  if (head === "iberia2025OtherWitnesses") return null;
  return "Probe statistic";
}

function flatten(
  node: unknown,
  path: string,
  context: { event: string; zone: string | null; file: string },
  out: Entry[],
): void {
  if (isRecord(node)) {
    const zone = typeof node.zone === "string" ? node.zone : context.zone;
    for (const [key, child] of Object.entries(node)) {
      if (SKIPPED_KEYS.has(key)) continue;
      const childPath = path === "" ? key : `${path}.${key}`;
      if (key === "zones" && isRecord(child)) {
        for (const [zoneId, zoneBody] of Object.entries(child)) {
          flatten(zoneBody, path, { ...context, zone: zoneId }, out);
        }
        continue;
      }
      flatten(child, childPath, { ...context, zone }, out);
    }
    return;
  }
  const leaf = path.split(".").pop() ?? path;
  const kind = classify(leaf, node);
  if (kind === undefined) return;
  out.push({
    event: context.event,
    zone: context.zone,
    statistic: path,
    value: node as TargetValue,
    kind,
    file: context.file,
    sectionTitle: sectionFor(path),
  });
}

function readJson(repoRoot: string, name: string): unknown {
  return JSON.parse(readFileSync(join(repoRoot, "reference", name), "utf8"));
}

export function loadEntries(repoRoot: string): Entry[] {
  const out: Entry[] = [];

  const expected = readJson(repoRoot, "expected.json");
  if (!isRecord(expected) || !Array.isArray(expected.events)) {
    throw new Error("expected.json has no events list");
  }
  for (const ev of expected.events as unknown[]) {
    if (!isRecord(ev) || typeof ev.id !== "string" || !Array.isArray(ev.zones)) {
      throw new Error("expected.json has an event without id or zones");
    }
    for (const zone of ev.zones as unknown[]) {
      if (!isRecord(zone) || typeof zone.country !== "string") {
        throw new Error(`expected.json event ${ev.id} has a zone without country`);
      }
      flatten(zone, "", { event: ev.id, zone: zone.country, file: "expected.json" }, out);
    }
  }
  if (isRecord(expected.iberia2025OtherWitnesses)) {
    flatten(
      expected.iberia2025OtherWitnesses,
      "iberia2025OtherWitnesses",
      { event: "iberia", zone: null, file: "expected.json" },
      out,
    );
  }

  const witnesses = readJson(repoRoot, "iberia-witnesses.json");
  if (!isRecord(witnesses)) throw new Error("iberia-witnesses.json is not an object");
  for (const key of ["sensorCommunity", "wspr", "energyCharts", "redElectrica"]) {
    flatten(
      witnesses[key],
      key,
      { event: "iberia", zone: null, file: "iberia-witnesses.json" },
      out,
    );
  }

  const earlier = readJson(repoRoot, "earlier-weeks.json");
  if (!isRecord(earlier)) throw new Error("earlier-weeks.json is not an object");
  const weeks: unknown = earlier.weeks;
  if (Array.isArray(weeks)) {
    for (const w of weeks as unknown[]) {
      if (!isRecord(w) || typeof w.event !== "string") continue;
      flatten(
        w,
        `earlierWeeks.week${String(w.week)}`,
        { event: w.event, zone: null, file: "earlier-weeks.json" },
        out,
      );
    }
  }
  const peaks: unknown = earlier.highestPeaks;
  if (Array.isArray(peaks)) {
    for (const p of peaks as unknown[]) {
      if (!isRecord(p) || typeof p.event !== "string") continue;
      const zone = typeof p.country === "string" ? p.country : null;
      flatten(
        p,
        `earlierWeeks.highestPeaks.week${String(p.week)}`,
        { event: p.event, zone, file: "earlier-weeks.json" },
        out,
      );
    }
  }
  return out;
}

function sorted(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
}

/** A statistic filter matches the full name, or a parent path such as `observatoryMinOverNormal`. */
function matchesStatistic(entry: Entry, wanted: string): boolean {
  return entry.statistic === wanted || entry.statistic.startsWith(`${wanted}.`);
}

function targetHandler(args: TargetArgs, context: { repoRoot: string }) {
  let entries: Entry[];
  let sections: readonly MethodSection[];
  try {
    // Requirement 9.2: an event id outside reference/events.json is a caller error.
    const events = loadEvents(context.repoRoot);
    if (!events.some((e) => e.id === args.event)) {
      return invalidEventId(
        args.event,
        events.map((e) => e.id),
      );
    }
    entries = loadEntries(context.repoRoot);
    sections = loadMethodSections(context.repoRoot);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unreadable";
    return corruptFixture("reference", reason);
  }

  const noReference = (): { ok: NoReference } => ({
    ok: {
      status: "no-reference",
      events: sorted(entries.map((e) => e.event)),
      statistics: sorted(entries.map((e) => e.statistic)),
    },
  });

  // A known event with no reference values, or an unknown statistic (Requirement 6.6),
  // is a normal no-reference answer.
  const ofEvent = entries.filter((e) => e.event === args.event);
  if (ofEvent.length === 0) return noReference();
  const selected =
    args.statistic === undefined
      ? ofEvent
      : ofEvent.filter((e) => matchesStatistic(e, args.statistic as string));
  if (selected.length === 0) return noReference();

  const usedSections = new Map<string, MethodSection>();
  const values = selected.map((e) => {
    const section =
      e.sectionTitle === null ? undefined : findMethodSection(sections, e.sectionTitle);
    if (section) usedSections.set(section.title, section);
    return {
      zone: e.zone,
      statistic: e.statistic,
      value: e.value,
      kind: e.kind,
      tolerance: toleranceFor(e.kind),
      certainty: "reference" as const,
      source: `reference/${e.file}`,
      methodSection: section?.title ?? null,
    };
  });

  return {
    ok: {
      status: "ok" as const,
      event: args.event,
      statistic: args.statistic ?? null,
      values,
      methodSections: [...usedSections.values()],
    },
  };
}

export const targetTool: ToolDefinition<TargetArgs> = {
  name: "target",
  description:
    "Independent reference values (acceptance targets) for one event, with tolerance, source file and the matching METHOD.md section. Optionally narrowed to one statistic.",
  inputShape: toolShapes.target,
  handler: targetHandler,
};
