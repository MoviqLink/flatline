/** What the Worker is given. `ASSETS` serves the built site (a static-assets binding). */
export interface Env {
  readonly LIVE_ORIGIN?: string | undefined;
  readonly ASSETS?: { fetch(request: Request): Promise<Response> };
}

export type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export const PROXY_TTL_SECONDS = 60;
export const UNAVAILABLE =
  "The live reading is not available right now. Try again in a few minutes.";

export const CORS = { "access-control-allow-origin": "*" } as const;

export function plain(body: string, status: number): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...CORS },
  });
}
