// The Worker of the observatory. Three jobs, none of which stores anything:
//   /live/*, /api/*, /lite*  the files of the live reading, fetched from LIVE_ORIGIN;
//   /mcp                     the same questions for a software agent;
//   everything else          the built site, with the single-page fallback.
import { plain, preflight } from "./env.js";
import type { Env, FetchImpl } from "./env.js";
import { handleMcp } from "./mcp/handler.js";
import { isProxied, proxy } from "./proxy.js";

export type { Env, FetchImpl } from "./env.js";

/** The handler with its network and clock passed in, so that a test can give a fake origin. */
export function makeHandler(fetchImpl: FetchImpl, now: () => number = () => Date.now() / 1000) {
  return async (request: Request, env: Env): Promise<Response> => {
    const { pathname } = new URL(request.url);
    if (request.method === "OPTIONS" && (pathname === "/mcp" || isProxied(pathname)))
      return preflight();
    if (pathname === "/mcp") return handleMcp(request, env, fetchImpl, now);
    if (isProxied(pathname)) return proxy(request, env, fetchImpl);
    if (env.ASSETS === undefined) return plain("Not found.", 404);
    return env.ASSETS.fetch(request);
  };
}

const handler = makeHandler((input, init) => fetch(input, init));

export default { fetch: handler };
