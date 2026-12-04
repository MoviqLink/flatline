import type { PageKey } from "../copy/pages.js";
import type { Route } from "../router/match-route.js";

/** The page of the menu a route belongs to. */
export function pageKeyOf(route: Route): PageKey {
  switch (route.page) {
    case "home":
      return "overview";
    case "replay-list":
      return "history";
    case "theatre":
    case "no-such-replay":
      return "replay";
    case "not-found":
      return "not-found";
    case "mesh3d":
      return "mesh";
    case "cards":
      return "devices";
    default:
      return route.page;
  }
}

/** The menu entry marked as current: a replay belongs to Blackout history. */
export const menuKeyOf = (route: Route): PageKey => {
  const key = pageKeyOf(route);
  if (key === "satellite" || key === "mesh") return "monitor";
  return key === "replay" ? "history" : key;
};
