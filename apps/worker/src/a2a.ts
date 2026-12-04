import { type Env, type FetchImpl } from "./env.js";
import { agentCard } from "./agent-card.js";
import { readLocalJournal, readLocalStatus } from "./local-observation.js";
import { json } from "./field-api.js";
import { context } from "./mcp/handler.js";
import { callTool } from "./mcp/tools.js";
import {
  fail,
  ok,
  isRecord,
  isRequest,
  INVALID_PARAMS,
  INVALID_REQUEST,
  METHOD_NOT_FOUND,
  PARSE_ERROR,
} from "./mcp/rpc.js";

export const CARD_PATH = "/.well-known/agent-card.json";

/** Resolves only the advertised, read-only commands. No arbitrary URLs, model calls or actions. */
function query(part: unknown): string | null {
  if (!isRecord(part)) return null;
  if (part.kind === "text" && typeof part.text === "string") {
    const input = part.text.trim();
    return /^(?:[a-z]{2}|zones|node|node-events)$/i.test(input) ? input.toUpperCase() : null;
  }
  if (part.kind === "data" && isRecord(part.data)) {
    const v = part.data.zone;
    if (typeof v === "string" && /^[a-z]{2}$/i.test(v)) return v.toUpperCase();
    if (
      part.data.query === "zones" ||
      part.data.query === "node" ||
      part.data.query === "node-events"
    )
      return part.data.query.toUpperCase();
  }
  return null;
}
export async function consult(request: Request, env: Env, fetchImpl: FetchImpl, now: number) {
  const { pathname, origin } = new URL(request.url);
  if (pathname === CARD_PATH)
    return request.method === "GET"
      ? json(agentCard(origin, !!env.nodeStatus, !!env.nodeEvents, env.bearerProtected))
      : json({ error: "GET required" }, 405);
  const c = context(request, env, fetchImpl, now);
  if (request.method !== "POST") return json({ error: "POST required" }, 405);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(fail(null, PARSE_ERROR, "Invalid JSON."), 400);
  }
  if (!isRequest(body) || body.id == null)
    return json(fail(null, INVALID_REQUEST, "A JSON-RPC request with an id is required."), 400);
  const id = body.id;
  if (body.method !== "message/send")
    return json(fail(id, METHOD_NOT_FOUND, "This agent supports message/send."));
  const message = isRecord(body.params) ? body.params.message : null;
  if (
    !isRecord(message) ||
    message.kind !== "message" ||
    message.role !== "user" ||
    typeof message.messageId !== "string" ||
    !message.messageId.trim() ||
    !Array.isArray(message.parts) ||
    message.parts.length !== 1
  )
    return json(fail(id, INVALID_PARAMS, "Send one user message with one TextPart or DataPart."));
  if (message.taskId !== undefined) return json(fail(id, -32001, "Task not found."));
  const q = query(message.parts[0]);
  if (!q || (q === "NODE" && !env.nodeStatus) || (q === "NODE-EVENTS" && !env.nodeEvents))
    return json(
      fail(id, INVALID_PARAMS, "Use a country code or one of the commands on the agent card."),
    );
  const data =
    q === "NODE" && env.nodeStatus
      ? await readLocalStatus(env.nodeStatus, now)
      : q === "NODE-EVENTS" && env.nodeEvents
        ? await readLocalJournal(env.nodeEvents, now)
        : (await callTool(q === "ZONES" ? "list_zones" : "get_zone", { zone: q }, c))!
            .structuredContent;
  const answer =
    "summary" in data && typeof data.summary === "string"
      ? data.summary
      : "error" in data
        ? String(data.error)
        : "events" in data
          ? data.available
            ? `Local UPS journal: ${Array.isArray(data.events) ? data.events.length : 0} events.`
            : "Local UPS journal unavailable."
          : "scope" in data
            ? `Local UPS: ${data.state}. Observed at ${data.observedAt ?? "unknown"}. ${data.stale ? "Stale reading." : "Current reading."}`
            : `${q}: ${data.level}. Reading of ${data.generatedAt}, ${data.stale ? "stale" : "fresh"}.`;
  return json(
    ok(id, {
      kind: "message",
      role: "agent",
      messageId: crypto.randomUUID(),
      ...(typeof message.contextId === "string" ? { contextId: message.contextId } : {}),
      parts: [
        { kind: "text", text: answer },
        { kind: "data", data },
      ],
    }),
  );
}
