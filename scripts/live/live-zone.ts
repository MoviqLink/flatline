import type { StateKind, StateZone } from "@flatline/catalog-types";
import type { ZoneResult } from "@flatline/engine";
import type { BuildInput } from "../build-catalog/types.ts";
import { answerLines } from "./lines.ts";
import { comparePower, recentProbeDrop } from "./power-comparison.ts";
import { nationalPower } from "./national-power.ts";
import type { StateArgs } from "./to-state.ts";

export function liveZone(
  a: StateArgs,
  z: BuildInput["zones"][number],
  r: ZoneResult,
  s: StateZone,
): StateZone {
  const probeDrop = recentProbeDrop(z, a.input.start);
  const since = probeDrop ?? (r.supportingBlocks.includes("atlas") ? s.since : null);
  const powerCheck = comparePower(
    [
      ...nationalPower(z.zone, a.results, a.now),
      ...(a.externalPower ?? []).filter((feed) => feed.country === z.zone),
    ],
    since,
    a.now,
  );
  const observedIncident = s.level === "watch" || s.level === "confirmed" || probeDrop !== null;
  if (!observedIncident || s.level === "no_reading") return { ...s, powerCheck };
  const corroborated = since !== null && powerCheck.evidence !== null;
  const kind: StateKind | null = corroborated
    ? {
        value: "electrical",
        label: "power",
        statistic: r.attribution.statistic,
        lowerThreshold: r.attribution.lowerThreshold,
        upperThreshold: r.attribution.upperThreshold,
      }
    : null;
  const level = corroborated ? "confirmed" : "watch";
  const recovering = corroborated && s.recovering;
  const openedAt = since ?? s.since;
  const lines = answerLines(
    {
      ...r,
      level,
      alert: corroborated,
      kind: kind?.value ?? null,
      episode: { open: true, openedAt, recovering },
    },
    false,
  );
  return {
    ...s,
    ...lines,
    level,
    kind,
    since: openedAt,
    recovering,
    note: corroborated ? s.note : "Possible incident. Cause unconfirmed.",
    powerCheck,
  };
}
