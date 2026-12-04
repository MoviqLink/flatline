import { CORS, type Env, type FetchImpl } from "./env.js";
import { readLocalJournal, readLocalStatus } from "./local-observation.js";
import { context } from "./mcp/handler.js";
import { callTool } from "./mcp/tools.js";

const ZONE_PATH = /^\/api\/v1\/status\/([A-Z]{2})\.json$/i;
const LIST_PATH = "/api/v1/status.json";
const NODE_PATH = "/api/v1/node.json";
const EVENTS_PATH = "/api/v1/node-events.json";

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { ...CORS, "cache-control": "no-store" } });

export function isFieldApi(path: string): boolean {
  return path === LIST_PATH || path === NODE_PATH || path === EVENTS_PATH || ZONE_PATH.test(path);
}

export async function fieldApi(
  request: Request,
  env: Env,
  fetchImpl: FetchImpl,
  now: number,
): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (request.method !== "GET") return json({ error: "GET required" }, 405);
  if (pathname === NODE_PATH)
    return env.nodeStatus
      ? json(await readLocalStatus(env.nodeStatus, now))
      : json({ error: "No local UPS configured." }, 404);
  if (pathname === EVENTS_PATH) {
    if (!env.nodeEvents) return json({ error: "No local UPS journal configured." }, 404);
    const journal = await readLocalJournal(env.nodeEvents, now);
    return json(journal, journal.available ? 200 : 503);
  }

  const c = context(request, env, fetchImpl, now);
  const zone = ZONE_PATH.exec(pathname)?.[1];
  const result = await callTool(zone === undefined ? "list_zones" : "get_zone", { zone }, c);
  if (!result) return json({ error: "No assessment is available." }, 503);
  const status = result.isError ? ((await c.state()) ? 404 : 503) : 200;
  return json(result.structuredContent, status);
}
