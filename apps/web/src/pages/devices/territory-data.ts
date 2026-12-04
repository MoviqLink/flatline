import { locationPrecisions } from "./territory-types.js";
import type { FetchLike } from "../../data/loaders.js";
import {
  epoch,
  finite,
  publishedStatus,
  readObservation,
  record,
  text,
} from "./territory-observation-input.js";

import type { TerritoryCountry, TerritoryNode } from "./territory-types.js";

const CODE = /^[A-Z]{2}$/;
function node(v: unknown, cutoffAt: number): TerritoryNode[] {
  if (!record(v)) return [];
  const {
    id,
    label,
    family,
    sourceId,
    latitude,
    longitude,
    locationPrecision,
    precisionKm,
    lastObservedAt,
    cadenceSeconds,
    status,
    statusObservedAt,
    observations,
  } = v;
  const precision = locationPrecisions.find((kind) => kind === locationPrecision);
  if (
    !text(id) ||
    !text(family) ||
    !text(sourceId) ||
    !finite(latitude) ||
    !finite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 ||
    !epoch(lastObservedAt) ||
    lastObservedAt > cutoffAt ||
    !precision ||
    (locationPrecision === "approximate-cell" && (!finite(precisionKm) || precisionKm <= 0))
  )
    return [];
  return [
    {
      id,
      ...(text(label) ? { label } : {}),
      family,
      sourceId,
      latitude,
      longitude,
      locationPrecision: precision,
      precisionKm: finite(precisionKm) ? precisionKm : null,
      lastObservedAt,
      cadenceSeconds: finite(cadenceSeconds) && cadenceSeconds > 0 ? cadenceSeconds : null,
      status: publishedStatus(status) ? status : "unknown",
      ...(epoch(statusObservedAt) && statusObservedAt <= cutoffAt ? { statusObservedAt } : {}),
      observations: Array.isArray(observations)
        ? observations
            .flatMap((item) => readObservation(item, cutoffAt))
            .sort((a, b) => a.observedAt - b.observedAt)
        : [],
    },
  ];
}

export function readTerritory(input: unknown, expected: string): TerritoryCountry | null {
  if (
    !record(input) ||
    input["schemaVersion"] !== 1 ||
    input["countryCode"] !== expected ||
    !epoch(input["cutoffAt"]) ||
    !Array.isArray(input["nodes"]) ||
    !Array.isArray(input["sources"])
  )
    return null;
  const cutoffAt = input["cutoffAt"];
  const sources = input["sources"].flatMap((source: unknown) =>
    record(source) && text(source["id"]) && text(source["label"])
      ? [
          {
            id: source["id"],
            label: source["label"],
            license: text(source["license"]) ? source["license"] : "",
          },
        ]
      : [],
  );
  const sourceIds = new Set(sources.map((source) => source.id));
  const nodes = input["nodes"]
    .flatMap((item: unknown) => node(item, cutoffAt))
    .filter((item) => sourceIds.has(item.sourceId));
  return { cutoffAt, nodes, sources };
}

async function json(url: string, fetchImpl: FetchLike): Promise<unknown> {
  const response = await fetchImpl(url);
  return response.ok ? response.json() : null;
}

export async function fetchTerritory(
  zone: string,
  fetchImpl: FetchLike,
): Promise<TerritoryCountry | null> {
  if (!CODE.test(zone)) return null;
  return readTerritory(await json(`/territory/v1/countries/${zone}.json`, fetchImpl), zone);
}
