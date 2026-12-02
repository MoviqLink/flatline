import { corruptFixture } from "./errors.ts";
import { loadEvents } from "./events.ts";
import { witnessesWithFixtures, witnessFixtureState, zonesWithFixtures } from "./fixtures.ts";
import { WITNESS_REGISTRY } from "./registry-view.ts";
import { toolShapes } from "./schemas.ts";
import type { ToolDefinition } from "./tool-types.ts";

const EVENTS_FILE = "reference/events.json";

export const listEventsTool: ToolDefinition = {
  name: "list_events",
  description:
    "List the recorded outage events with id, onset (ISO 8601, UTC), affected countries, " +
    "and the zones and witnesses whose fixtures are present locally.",
  inputShape: toolShapes.list_events,
  handler: (_args: unknown, { repoRoot }) => {
    let events;
    try {
      events = loadEvents(repoRoot);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unreadable";
      return corruptFixture(EVENTS_FILE, reason);
    }
    return {
      ok: {
        events: events.map((event) => ({
          id: event.id,
          onset: event.onsetIso,
          countries: event.countries,
          fixtures: zonesWithFixtures(repoRoot, event).map((zone) => ({
            zone,
            witnesses: witnessesWithFixtures(repoRoot, event.id, zone),
          })),
        })),
      },
    };
  },
};

export const listWitnessesTool: ToolDefinition = {
  name: "list_witnesses",
  description:
    "List the witnesses of the registry with id, kind, families, maximum age in seconds, " +
    "storable flag and credit line. Non-storable witnesses also report whether their " +
    "fixtures are present or absent on this machine.",
  inputShape: toolShapes.list_witnesses,
  handler: (_args: unknown, { repoRoot }) => {
    let events;
    try {
      events = loadEvents(repoRoot);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unreadable";
      return corruptFixture(EVENTS_FILE, reason);
    }
    return {
      ok: {
        witnesses: WITNESS_REGISTRY.map((entry) => ({
          id: entry.id,
          kind: entry.kind,
          families: [...new Set(entry.signals.map((s) => s.family))],
          maxAgeSeconds: entry.maxAgeSeconds,
          storable: entry.storable,
          creditLine: entry.creditLine,
          ...(entry.storable ? {} : { fixtures: witnessFixtureState(repoRoot, entry.id, events) }),
        })),
      },
    };
  },
};
