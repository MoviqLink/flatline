import type { PageKey } from "./pages.js";

export interface NavEntry {
  readonly key: Exclude<PageKey, "replay" | "not-found" | "contact" | "privacy">;
  readonly path: string;
  readonly title: string;
  readonly line: string;
}

export const NAV: readonly NavEntry[] = [
  { key: "overview", path: "/", title: "Home", line: "How the Flatline network works." },
  {
    key: "incidents",
    path: "/incidencias",
    title: "Incidents",
    line: "The state of the grid, now.",
  },
  {
    key: "grid",
    path: "/grid",
    title: "Power grid",
    line: "What operators publish: demand against what is normal.",
  },
  {
    key: "devices",
    path: "/devices",
    title: "Connected devices",
    line: "The beacons: who is reporting and who fell silent.",
  },
  {
    key: "monitor",
    path: "/monitor",
    title: "Territorial monitor",
    line: "Explore the device map and night imagery for the same country.",
  },
  {
    key: "mesh",
    path: "/mapa/ES",
    title: "Territorial mesh",
    line: "Inspect regions, device groups and individual readings.",
  },
  {
    key: "satellite",
    path: "/satelite",
    title: "Night observatory",
    line: "Compare the latest usable night image with an earlier reference.",
  },
  {
    key: "history",
    path: "/history",
    title: "Blackout history",
    line: "Real blackouts, replayed minute by minute.",
  },
  {
    key: "scoreboard",
    path: "/scoreboard",
    title: "Accuracy",
    line: "How often Flatline is right, and where it failed.",
  },
  {
    key: "radio",
    path: "/radio",
    title: "Radio and mesh",
    line: "The same answer in one line of text.",
  },
  { key: "agents", path: "/agents", title: "For agents", line: "Ask from software: JSON and MCP." },
  {
    key: "sources",
    path: "/sources",
    title: "Credits",
    line: "How it knows, and whose data it is.",
  },
];
