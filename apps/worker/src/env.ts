/** What the Worker is given. `ASSETS` serves the built site (a static-assets binding). */
export interface Env {
  readonly bearerProtected?: boolean;
  readonly nodeEvents?: () => Promise<unknown>;
  readonly nodeStatus?: () => Promise<unknown>;
  readonly LIVE_ORIGIN?: string | undefined;
  readonly ASSETS?: { fetch(request: Request): Promise<Response> };
}

export type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export const PROXY_TTL_SECONDS = 60;
/** The longest the Worker waits for the origin, in milliseconds. */
export const ORIGIN_TIMEOUT_MS = 8000;
export const UNAVAILABLE =
  "The live reading is not available right now. Try again in a few minutes.";

export const CORS = { "access-control-allow-origin": "*" } as const;

/** The answer to a CORS preflight: any page may read the files and post to /mcp. */
export const preflight = (): Response =>
  new Response(null, {
    status: 204,
    headers: {
      ...CORS,
      "access-control-allow-methods": "GET, HEAD, POST, OPTIONS",
      "access-control-allow-headers": "content-type, accept, mcp-protocol-version",
      "access-control-max-age": "86400",
    },
  });

export function plain(body: string, status: number): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...CORS },
  });
}
