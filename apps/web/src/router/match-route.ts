import type { CatalogIndex } from "@flatline/catalog-types";

export type Route =
  | { readonly page: "home" }
  | { readonly page: "incidents" }
  | { readonly page: "grid"; readonly zone?: string }
  | { readonly page: "devices" }
  | { readonly page: "monitor" | "satellite" | "mesh3d" | "cards" }
  | { readonly page: "mesh"; readonly zone: string }
  | { readonly page: "replay-list" }
  | { readonly page: "theatre"; readonly eventId: string }
  | { readonly page: "scoreboard" }
  | { readonly page: "radio" }
  | { readonly page: "agents" }
  | { readonly page: "sources" }
  | { readonly page: "contact" | "privacy" }
  | { readonly page: "not-found" }
  | { readonly page: "no-such-replay"; readonly eventId: string };

const STATIC: Readonly<Record<string, Route>> = {
  "/": { page: "home" },
  "/incidencias": { page: "incidents" },
  "/grid": { page: "grid" },
  "/devices": { page: "devices" },
  "/monitor": { page: "monitor" },
  "/satelite": { page: "satellite" },
  "/interconexion-3d": { page: "mesh3d" },
  "/fichas": { page: "cards" },
  "/history": { page: "replay-list" },
  "/scoreboard": { page: "scoreboard" },
  "/radio": { page: "radio" },
  "/agents": { page: "agents" },
  "/sources": { page: "sources" },
  "/contacto": { page: "contact" },
  "/privacidad": { page: "privacy" },
};

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

const trim = (pathname: string): string => {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
};

/** The old addresses `/replay` and `/replay/<id>` lead to `/history` and `/history/<id>`. */
export function redirectFor(pathname: string): string | null {
  const m = /^\/replay(\/[^/]+)?$/.exec(trim(pathname));
  return m === null ? null : `/history${m[1] ?? ""}`;
}

/**
 * Pure path to route. The query string is not part of `pathname` and is ignored.
 * `/history/<id>` is a theatre until the catalogue index has loaded; once it has,
 * an id that is not in it gives "no-such-replay".
 */
export function matchRoute(pathname: string, catalogIndex: CatalogIndex | null): Route {
  const path = trim(redirectFor(pathname) ?? pathname);
  const fixed = STATIC[path];
  if (fixed !== undefined) return fixed;
  const country = /^\/grid\/([a-z]{2})$/i.exec(path);
  if (country?.[1]) return { page: "grid", zone: country[1].toUpperCase() };
  const mesh = /^\/mapa\/([a-z]{2})$/i.exec(path);
  if (mesh?.[1]) return { page: "mesh", zone: mesh[1].toUpperCase() };
  const m = /^\/history\/([^/]+)$/.exec(path);
  if (m === null) return { page: "not-found" };
  const eventId = decode(m[1] ?? "");
  if (eventId === null || eventId === "") return { page: "not-found" };
  if (catalogIndex !== null && !catalogIndex.events.some((e) => e.id === eventId)) {
    return { page: "no-such-replay", eventId };
  }
  return { page: "theatre", eventId };
}
