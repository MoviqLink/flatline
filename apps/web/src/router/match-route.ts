import type { CatalogIndex } from "@flatline/catalog-types";

export type Route =
  | { readonly page: "home" }
  | { readonly page: "replay-list" }
  | { readonly page: "theatre"; readonly eventId: string }
  | { readonly page: "scoreboard" }
  | { readonly page: "sources" }
  | { readonly page: "not-found" }
  | { readonly page: "no-such-replay"; readonly eventId: string };

const STATIC: Readonly<Record<string, Route>> = {
  "/": { page: "home" },
  "/replay": { page: "replay-list" },
  "/scoreboard": { page: "scoreboard" },
  "/sources": { page: "sources" },
};

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/**
 * Pure path to route. The query string is not part of `pathname` and is ignored.
 * `/replay/<id>` is a theatre until the catalogue index has loaded; once it has,
 * an id that is not in it gives "no-such-replay".
 */
export function matchRoute(pathname: string, catalogIndex: CatalogIndex | null): Route {
  const trimmed = pathname.replace(/\/+$/, "");
  const path = trimmed === "" ? "/" : trimmed;
  const fixed = STATIC[path];
  if (fixed !== undefined) return fixed;
  const m = /^\/replay\/([^/]+)$/.exec(path);
  if (m === null) return { page: "not-found" };
  const eventId = decode(m[1] ?? "");
  if (eventId === null || eventId === "") return { page: "not-found" };
  if (catalogIndex !== null && !catalogIndex.events.some((e) => e.id === eventId)) {
    return { page: "no-such-replay", eventId };
  }
  return { page: "theatre", eventId };
}
