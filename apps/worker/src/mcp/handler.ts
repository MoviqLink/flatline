// POST /mcp: Model Context Protocol over HTTP, stateless. One JSON object in, one JSON object
// out. No session, no stream, no storage. Anything but POST is answered 405.
import { validateStateFile, type StateFile } from "@flatline/catalog-types";
import { CORS } from "../env.js";
import type { Env, FetchImpl } from "../env.js";
import { callLocalTool, localTools } from "./local-tools.js";
import { readOrigin } from "../proxy.js";
import {
  INVALID_PARAMS,
  INVALID_REQUEST,
  METHOD_NOT_FOUND,
  PARSE_ERROR,
  PROTOCOL_VERSION,
  SERVER_INFO,
  fail,
  isRecord,
  isRequest,
  ok,
} from "./rpc.js";
import type { RpcResponse } from "./rpc.js";
import { TOOLS, callTool } from "./tools.js";
import type { ToolContext } from "./tools.js";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  ...CORS,
};
const json = (body: RpcResponse, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

export function context(
  request: Request,
  env: Env,
  fetchImpl: FetchImpl,
  now: number,
): ToolContext {
  let cached: Promise<StateFile | null> | undefined;
  const state = (): Promise<StateFile | null> =>
    (cached ??= readOrigin("/api/v1/state.json", env, fetchImpl)
      .then((t) => {
        if (t === null) return null;
        const checked = validateStateFile(JSON.parse(t));
        return checked.ok ? checked.value : null;
      })
      .catch(() => null));
  return {
    state,
    now,
    file: (path) => readOrigin(path, env, fetchImpl),
    site: async (path) => {
      try {
        const res = await env.ASSETS?.fetch(new Request(new URL(path, request.url)));
        return res?.ok === true ? ((await res.json()) as unknown) : null;
      } catch {
        return null;
      }
    },
  };
}

export async function handleMcp(
  request: Request,
  env: Env,
  fetchImpl: FetchImpl,
  clock: () => number,
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response("Method not allowed. Send a JSON-RPC message with POST.", {
      status: 405,
      headers: { allow: "POST", ...CORS },
    });
  }
  let body: unknown;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return json(fail(null, PARSE_ERROR, "The body is not valid JSON."), 400);
  }
  if (!isRequest(body))
    return json(fail(null, INVALID_REQUEST, "Send one JSON-RPC 2.0 request object."), 400);
  const id = body.id ?? null;
  if (body.id === undefined) return new Response(null, { status: 202, headers: CORS });
  switch (body.method) {
    case "initialize":
      return json(
        ok(id, {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        }),
      );
    case "ping":
      return json(ok(id, {}));
    case "tools/list":
      return json(
        ok(id, {
          tools: [
            ...TOOLS.filter(
              (tool) =>
                env.ASSETS !== undefined ||
                (tool.name !== "list_blackouts" && tool.name !== "get_scoreboard"),
            ),
            ...localTools(env),
          ].map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
          })),
        }),
      );
    case "tools/call": {
      const p = isRecord(body.params) ? body.params : {};
      if (typeof p["name"] !== "string")
        return json(fail(id, INVALID_PARAMS, "`name` is required."));
      const local = localTools(env).some((tool) => tool.name === p["name"]);
      if (local) {
        const args = p["arguments"];
        if (args !== undefined && (!isRecord(args) || Object.keys(args).length > 0)) {
          return json(fail(id, INVALID_PARAMS, "This local tool takes no arguments."));
        }
        const data = await callLocalTool(p["name"], env, clock());
        return json(
          ok(id, {
            content: [{ type: "text", text: JSON.stringify(data) }],
            structuredContent: data,
          }),
        );
      }
      const result = await callTool(
        p["name"],
        p["arguments"],
        context(request, env, fetchImpl, clock()),
      );
      return json(
        result === null ? fail(id, INVALID_PARAMS, `Unknown tool: ${p["name"]}`) : ok(id, result),
      );
    }
    default:
      return json(fail(id, METHOD_NOT_FOUND, `Method not found: ${body.method}`));
  }
}
