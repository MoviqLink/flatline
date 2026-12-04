// /live/*, /api/* and /lite*: the same path, fetched from LIVE_ORIGIN, cached for 60 seconds.
// The origin is a static host of plain files. One subrequest per request, no parsing, no storage.
import { CORS, ORIGIN_TIMEOUT_MS, PROXY_TTL_SECONDS, UNAVAILABLE, plain } from "./env.js";
import type { Env, FetchImpl } from "./env.js";

const SATELLITE_INDEX = "/live/satellite/index.json";
const NOT_FOUND = "There is no such file in the live reading.";
const SAFE = /^\/[A-Za-z0-9._/-]*$/;
const TYPES: Readonly<Record<string, string>> = {
  json: "application/json; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  html: "text/html; charset=utf-8",
  png: "image/png",
};

export const isProxied = (path: string): boolean =>
  path.startsWith("/live/") ||
  path.startsWith("/api/") ||
  path === "/lite" ||
  path.startsWith("/lite/");

/** `/lite/` is the index (`/lite` is redirected to it); `/lite/ES` is `/lite/ES.html`. */
export function originPath(path: string): string {
  if (path === "/lite" || path === "/lite/") return "/lite/index.html";
  if (path === "/lite/es" || path === "/lite/es/") return "/lite/es/index.html";
  if (path.startsWith("/lite/") && !/\.[A-Za-z0-9]+$/.test(path)) return `${path}.html`;
  return path;
}

export const typeOf = (path: string): string =>
  TYPES[path.split(".").pop() ?? ""] ?? "application/octet-stream";

/** The origin's answer for one path: the response, "missing" for a 404, null for any other failure. */
async function openOrigin(
  path: string,
  env: Env,
  fetchImpl: FetchImpl,
): Promise<Response | "missing" | null> {
  const base = (env.LIVE_ORIGIN ?? "").trim().replace(/\/+$/, "");
  if (base === "" || !SAFE.test(path) || path.includes("..")) return null;
  try {
    const res = await fetchImpl(`${base}${path}`, {
      cf: { cacheTtl: PROXY_TTL_SECONDS, cacheEverything: true },
      signal: AbortSignal.timeout(ORIGIN_TIMEOUT_MS),
    } as RequestInit);
    if (res.status === 404) return "missing";
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

/** The text of one small file of the live reading, or null when the origin does not give it. */
export async function readOrigin(
  path: string,
  env: Env,
  fetchImpl: FetchImpl,
): Promise<string | null> {
  const res = await openOrigin(path, env, fetchImpl);
  try {
    return res === null || res === "missing" ? null : await res.text();
  } catch {
    return null;
  }
}

export async function proxy(request: Request, env: Env, fetchImpl: FetchImpl): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Only GET is answered here.", {
      status: 405,
      headers: { allow: "GET, HEAD", ...CORS },
    });
  }
  const url = new URL(request.url);
  // The language indexes link to their country pages with relative paths.
  if (url.pathname === "/lite" || url.pathname === "/lite/es")
    return new Response(null, {
      status: 308,
      headers: { location: `${url.pathname}/${url.search}`, ...CORS },
    });
  const path = originPath(url.pathname);
  const res = await openOrigin(path, env, fetchImpl);
  if (res === "missing" && path === SATELLITE_INDEX) {
    return new Response(request.method === "HEAD" ? null : "{}", {
      headers: { "content-type": TYPES.json ?? "application/json", ...CORS },
    });
  }
  if (res === "missing") return plain(NOT_FOUND, 404);
  if (res === null) return plain(UNAVAILABLE, 503);
  // The body is passed through as a stream: the live bundle is large and is never parsed here.
  return new Response(request.method === "HEAD" ? null : res.body, {
    status: 200,
    headers: {
      "content-type": typeOf(path),
      "cache-control": `public, max-age=${String(PROXY_TTL_SECONDS)}`,
      ...CORS,
    },
  });
}
