import { createServer, type IncomingMessage } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { makeHandler } from "@flatline/worker";
import { authenticated, loopbackHost, validBearer } from "./access.ts";
import type { SnapshotCache } from "./snapshot.ts";

export interface GatewayConfig {
  port: number;
  host: string;
  cache: SnapshotCache;
  ups?: string;
  base?: URL;
  token?: string;
  clock?: () => number;
}

const BODY_LIMIT = 32 * 1024;
const LOCAL_JSON_LIMIT = 128 * 1024;
const CARD_PATH = "/.well-known/agent-card.json";

async function bodyOf(req: IncomingMessage): Promise<string | null> {
  const length = req.headers["content-length"];
  if (length !== undefined && Number(length) > BODY_LIMIT) return null;
  let n = 0;
  const chunks: Buffer[] = [];
  for await (const data of req.iterator({ destroyOnReturn: false })) {
    const chunk = Buffer.from(data);
    n += chunk.length;
    if (n > BODY_LIMIT) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function localJson(path: string): Promise<unknown> {
  try {
    if ((await stat(path)).size > LOCAL_JSON_LIMIT) return null;
    return JSON.parse(await readFile(path, "utf8")) as unknown;
  } catch {
    return null;
  }
}

function boundBase(host: string, port: number): URL {
  return new URL(`http://${host.includes(":") ? "[" + host + "]" : host}:${port}`);
}

export function localServer(cfg: GatewayConfig) {
  if (cfg.token === undefined ? !loopbackHost(cfg.host) : !validBearer(cfg.token)) {
    throw new Error("A valid bearer token is required outside loopback.");
  }
  const handler = makeHandler(async (input) => {
    const state = cfg.cache.state;
    if (!state) return new Response(null, { status: 503 });
    const { pathname } = new URL(input);
    if (pathname === "/api/v1/state.json") return Response.json(state);
    const line = /^\/api\/v1\/line\/([A-Z]{2})(\.short)?\.txt$/.exec(pathname);
    const row = line && state.zones[line[1]!];
    const text = row && (line?.[2] ? row.lineShort : row.line);
    return text ? new Response(text + "\n") : new Response(null, { status: 404 });
  }, cfg.clock);
  const ups = cfg.ups;
  const env = {
    LIVE_ORIGIN: "http://snapshot.invalid",
    bearerProtected: !!cfg.token,
    ...(ups
      ? {
          nodeStatus: () => localJson(ups),
          nodeEvents: () => localJson(ups + ".events.json"),
        }
      : {}),
  };
  const server = createServer(async (req, res) => {
    const send = (status: number, text: string, type = "text/plain; charset=utf-8") => {
      res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
      res.end(text);
    };
    try {
      const path = req.url ?? "/";
      if (!path.startsWith("/") || path.startsWith("//")) return send(400, "Invalid path.");
      const address = server.address();
      const listen = boundBase(
        cfg.host,
        typeof address === "object" && address ? address.port : cfg.port,
      );
      const base = cfg.base ?? listen;
      const host = req.headers.host;
      if (!cfg.token && host !== listen.host && host !== base.host)
        return send(403, "Use the configured host.");
      const url = new URL(path, base);
      if (url.origin !== base.origin) return send(400, "Invalid path.");
      if (req.headers.origin !== undefined && req.headers.origin !== base.origin) {
        return send(403, "Use a same-origin client.");
      }
      if (
        cfg.token &&
        !(req.method === "GET" && url.pathname === CARD_PATH) &&
        !authenticated(req.headers.authorization, cfg.token)
      ) {
        res.setHeader("www-authenticate", "Bearer");
        return send(401, "Authentication required.");
      }
      if (req.method === "GET" && url.pathname === "/") {
        return send(
          200,
          [
            "Flatline field node",
            "Regional assessment: GET /api/v1/status/FR.json or /api/v1/status.json",
            "Local UPS: GET /api/v1/node.json and /api/v1/node-events.json",
            "Snapshot and sync times: GET /api/v1/gateway.json",
            "Agents: /.well-known/agent-card.json or /mcp",
            "",
          ].join("\n"),
        );
      }
      if (req.method === "GET" && url.pathname === "/api/v1/gateway.json") {
        const c = cfg.cache;
        return send(
          200,
          JSON.stringify({
            sync: c.sync,
            lastAttempt: c.lastAttempt,
            lastSuccess: c.lastSuccess,
            snapshotAt: c.state?.reading.generatedAt ?? null,
          }),
          "application/json",
        );
      }
      const payload = req.method === "POST" ? await bodyOf(req) : undefined;
      if (payload === null) {
        res.setHeader("connection", "close");
        req.resume();
        return send(413, "Request body is too large.");
      }
      const headers = new Headers();
      for (const key of ["accept", "content-type", "mcp-protocol-version"]) {
        const val = req.headers[key];
        if (typeof val === "string") headers.set(key, val);
      }
      const response = await handler(
        new Request(url, {
          method: req.method ?? "GET",
          headers,
          ...(payload !== undefined ? { body: payload } : {}),
        }),
        env,
      );
      const outgoing = new Headers(response.headers);
      for (const key of [...outgoing.keys()]) {
        if (key.startsWith("access-control-")) outgoing.delete(key);
      }
      outgoing.set("cache-control", "no-store");
      res.writeHead(response.status, Object.fromEntries(outgoing));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      if (!res.headersSent) send(400, "Request could not be served.");
      else res.end();
    }
  });
  return server;
}
