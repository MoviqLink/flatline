import type { Env } from "../env.js";
import { readLocalJournal, readLocalStatus } from "../local-observation.js";
import { NONE } from "./tool-types.js";

const STATUS = {
  name: "get_node",
  description: "Latest UPS reading at this installation, with timestamp and freshness.",
  inputSchema: NONE,
};
const EVENTS = {
  name: "get_node_events",
  description: "Local journal of known utility and battery transitions with their original times.",
  inputSchema: NONE,
};

export function localTools(env: Env) {
  return [...(env.nodeStatus ? [STATUS] : []), ...(env.nodeEvents ? [EVENTS] : [])];
}

export async function callLocalTool(name: string, env: Env, now: number) {
  if (name === STATUS.name && env.nodeStatus) return readLocalStatus(env.nodeStatus, now);
  if (name === EVENTS.name && env.nodeEvents) return readLocalJournal(env.nodeEvents, now);
  return null;
}
