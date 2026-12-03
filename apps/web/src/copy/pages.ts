// Titles, descriptions, opening sentences and next steps of the pages: the one place they are written.
export type PageKey =
  | "overview"
  | "grid"
  | "devices"
  | "history"
  | "replay"
  | "scoreboard"
  | "radio"
  | "agents"
  | "sources"
  | "not-found";

export interface NavEntry {
  readonly key: Exclude<PageKey, "replay" | "not-found">;
  readonly path: string;
  readonly title: string;
  readonly line: string;
}

export const NAV: readonly NavEntry[] = [
  { key: "overview", path: "/", title: "Overview", line: "The state of the grid, now." },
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
    title: "Method and sources",
    line: "How it knows, and whose data it is.",
  },
];
export const LITE_PATH = "/lite/";
export const LITE_LABEL = "Text version for a weak signal";
export const FOOTER_LINE =
  "Open source. Public data only. Every figure carries its source and its certainty.";

export const FOOTER_COLUMNS: readonly {
  readonly title: string;
  readonly keys: readonly string[];
}[] = [
  { title: "Panel", keys: ["overview", "grid", "devices", "history"] },
  { title: "Proof", keys: ["scoreboard", "sources", "agents"] },
  { title: "Without internet", keys: ["radio", "lite"] },
];

export const PAGE_TEXT: Readonly<
  Record<
    PageKey,
    { readonly title: string; readonly description: string; readonly opening: string }
  >
> = {
  overview: {
    title: "Overview",
    description:
      "The real state of the power grid over the zones Flatline watches, and how long ago it was updated.",
    opening:
      "Flatline detects power blackouts from the outside, by listening to the devices that fall silent.",
  },
  grid: {
    title: "Power grid",
    description: "Electricity use published by grid operators, against its usual level.",
    opening:
      "How much electricity each zone is using now, by its grid operator's own figures. A sudden fall is the most direct sign of a blackout.",
  },
  devices: {
    title: "Connected devices",
    description: "Plugged-in devices that report to public networks, and how many are silent.",
    opening:
      "Plugged-in devices report to public networks every few minutes. When the power fails, they stop.",
  },
  history: {
    title: "Blackout history",
    description: "Real blackouts replayed minute by minute through the same detector.",
    opening: "Real blackouts, replayed through the same detector.",
  },
  replay: {
    title: "Replay",
    description: "A past blackout replayed minute by minute from open archives.",
    opening: "A past event, replayed minute by minute.",
  },
  scoreboard: {
    title: "Accuracy",
    description: "How often Flatline is right, and where it failed, regenerated from data.",
    opening: "How often Flatline is right, and where it failed.",
  },
  radio: {
    title: "Radio and mesh",
    description: "The answer for a zone as one line of text, for radio and mesh links.",
    opening: "Designed to be asked over radio. Not tested on air.",
  },
  agents: {
    title: "For agents",
    description: "The same answers for software: a JSON file, one-line answers and an MCP server.",
    opening: "Software can ask Flatline the same questions. Read only, no key.",
  },
  sources: {
    title: "Method and sources",
    description: "How Flatline knows, and whose data it uses.",
    opening: "How it knows, and whose data it is.",
  },
  "not-found": {
    title: "Page not found",
    description: "This page does not exist.",
    opening: "This page does not exist.",
  },
};

/** One button to the next step of the line through the site. */
export const NEXT_STEP: Readonly<
  Partial<Record<PageKey, { readonly to: string; readonly label: string }>>
> = {
  overview: { to: "/grid", label: "Power grid" },
  grid: { to: "/devices", label: "Connected devices" },
  devices: { to: "/history", label: "Blackout history" },
  replay: { to: "/scoreboard", label: "Accuracy" },
  scoreboard: { to: "/sources", label: "Method and sources" },
  sources: { to: "/radio", label: "Radio and mesh" },
  radio: { to: "/agents", label: "For agents" },
};

export const documentTitle = (key: PageKey): string => `${PAGE_TEXT[key].title} · Flatline`;
