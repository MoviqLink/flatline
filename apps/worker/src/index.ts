// The Worker serves live files, read-only regional queries and the built observation site.
import { plain, preflight } from "./env.js";
import type { Env, FetchImpl } from "./env.js";
import { CARD_PATH, consult } from "./a2a.js";
import { fieldApi, isFieldApi } from "./field-api.js";
import { handleMcp } from "./mcp/handler.js";
import { isProxied, proxy } from "./proxy.js";

export type { Env, FetchImpl } from "./env.js";

/** The handler with its network and clock passed in, so that a test can give a fake origin. */
export function makeHandler(fetchImpl: FetchImpl, now: () => number = () => Date.now() / 1000) {
  return async (request: Request, env: Env): Promise<Response> => {
    const { pathname } = new URL(request.url);
    const agent = pathname === CARD_PATH || pathname === "/a2a";
    const field = isFieldApi(pathname);
    if (pathname === "/api/contact/issue-tracker" && ["GET", "HEAD"].includes(request.method))
      return Response.redirect("https://github.com/MoviqLink/flatline/issues");
    if (
      request.method === "OPTIONS" &&
      (agent || field || pathname === "/mcp" || isProxied(pathname))
    )
      return preflight();
    if (agent) return consult(request, env, fetchImpl, now());
    if (field) return fieldApi(request, env, fetchImpl, now());
    if (pathname === "/mcp") return handleMcp(request, env, fetchImpl, now);
    if (isProxied(pathname)) return proxy(request, env, fetchImpl);
    if (env.ASSETS === undefined) return plain("Not found.", 404);
    return env.ASSETS.fetch(request);
  };
}

const handler = makeHandler((input, init) => fetch(input, init));

export default { fetch: handler };
