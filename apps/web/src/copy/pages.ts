// Navigation and metadata for each page.
export type PageKey =
  | "overview"
  | "incidents"
  | "grid"
  | "devices"
  | "monitor"
  | "mesh"
  | "satellite"
  | "history"
  | "replay"
  | "scoreboard"
  | "radio"
  | "agents"
  | "sources"
  | "contact"
  | "privacy"
  | "not-found";

export const LITE_PATH = "/lite/";
export const litePath = (language: "en" | "es"): string =>
  language === "es" ? LITE_PATH + "es/" : LITE_PATH;
export const PAGE_TEXT: Readonly<
  Record<
    PageKey,
    { readonly title: string; readonly description: string; readonly opening: string }
  >
> = {
  overview: {
    title: "Home",
    description:
      "A network of connected devices that helps detect interruptions in the power grid.",
    opening:
      "Flatline links thousands of devices and compares their signals with electrical measurements to locate cuts and follow recovery.",
  },
  incidents: {
    title: "Incidents",
    description: "Current readings and incident reports for monitored countries.",
    opening: "Live status across the countries Flatline monitors.",
  },
  grid: {
    title: "Power grid",
    description: "Electricity use published by grid operators, against its usual level.",
    opening: "Choose a country to see its electricity, connected devices and recorded outages.",
  },
  devices: {
    title: "Connected devices",
    description: "Plugged-in devices that report to public networks, and how many are silent.",
    opening:
      "Plugged-in devices report to public networks every few minutes. A loss of power or internet can interrupt their reports.",
  },
  monitor: {
    title: "Territorial monitor",
    description: "Live device signals and measured cross-border electricity flows.",
    opening: "Live device signals and measured cross-border electricity flows.",
  },
  mesh: {
    title: "Territorial mesh",
    description: "Inspect regions, device groups and individual readings.",
    opening: "Inspect regions, device groups and individual readings.",
  },
  satellite: {
    title: "Night observatory",
    description: "Compare the latest usable night image with an earlier reference.",
    opening: "Compare the latest usable night image with an earlier reference.",
  },
  history: {
    title: "Blackout history",
    description: "Real blackouts replayed minute by minute through the same detector.",
    opening: "Real blackouts, replayed through the same detector.",
  },
  replay: {
    title: "Replay",
    description: "A past blackout replayed minute by minute from open archives.",
    opening: "Reconstruction from archived signals",
  },
  scoreboard: {
    title: "Accuracy",
    description: "Historical results and confirmation times from Flatline's archived replays.",
    opening: "Historical results from running Flatline on archived incident data.",
  },
  radio: {
    title: "Radio and mesh",
    description: "The answer for a zone as one line of text, for radio and mesh links.",
    opening:
      "This simulator shows how a short radio message could return the status of an area when internet access is limited. Flatline has yet to put a station on the air.",
  },
  agents: {
    title: "For agents",
    description: "The same answers for software: a JSON file, one-line answers and an MCP server.",
    opening: "Software can ask Flatline the same questions. Read only, no key.",
  },
  sources: {
    title: "Credits",
    description: "How Flatline knows, and whose data it uses.",
    opening: "How it knows, and whose data it is.",
  },
  contact: {
    title: "Contact",
    description: "Contact information for Flatline.",
    opening: "Get in touch about Flatline or the information on this site.",
  },
  privacy: {
    title: "Privacy",
    description: "How Flatline handles information when you browse the site.",
    opening: "You can consult Flatline without creating an account.",
  },
  "not-found": {
    title: "Page not found",
    description: "This page does not exist.",
    opening: "This page does not exist.",
  },
};

export const documentTitle = (key: PageKey): string => `${PAGE_TEXT[key].title} · Flatline`;
