/** The generated sections of docs/NODE.md: settings, assumptions, power budget and options. */
import { BUDGET_ASSUMPTIONS } from "./budget-settings.ts";
import { arithmeticRows, settingRows } from "./node-doc-budget.ts";
import { code, section, table } from "./node-doc-format.ts";
import { DEFAULT_ID_FILE, DEFAULT_QUEUE_FILE } from "./options.ts";
import { NODE_SETTINGS } from "./settings.ts";
import type { Setting } from "./settings.ts";

function settingTable(settings: Record<string, Setting<number>>): string[] {
  const rows = Object.entries(settings).map(([name, s]) => [
    code(name),
    String(s.value),
    s.kind,
    s.meaning,
  ]);
  return table(["Setting", "Default", "Kind", "Meaning"], rows);
}

export function settingsSection(): string[] {
  return section("settings", "apps/node/src/settings.ts (NODE_SETTINGS)", [
    ...settingTable(NODE_SETTINGS),
  ]);
}

export function assumptionsSection(): string[] {
  return section("assumptions", "apps/node/src/budget-settings.ts (BUDGET_ASSUMPTIONS)", [
    ...settingTable(BUDGET_ASSUMPTIONS),
  ]);
}

export function budgetSection(): string[] {
  const rows = [...settingRows(), ...arithmeticRows()].map((r) => [r.name, r.value, r.unit, r.how]);
  const inputs = "NODE_SETTINGS, BUDGET_ASSUMPTIONS, apps/node/src/node-doc-budget.ts";
  return section("budget", inputs, table(["Figure", "Value", "Unit", "How"], rows));
}

export function optionsSection(): string[] {
  const rows = [
    ["--power-file <path>", "Read the power state from a file. Choose one power source."],
    ["--power-command <command>", "Run a command. Exit code 0 is present, 1 is absent."],
    ["--power-stdin", "Read one power state per line on stdin."],
    ["--power-nut <name>", "Read one status variable from a local UPS via Network UPS Tools."],
    [
      "--nut-status-file <path>",
      "Write the latest UPS observation to a local JSON file. Can run without a receiver or node ID.",
    ],
    ["--zone <CC[-cell]>", "Zone: a country code, optionally a hyphen and a short cell."],
    ["--deliver <url>", "Address that receives the reports. An http or https URL."],
    ["--id-file <path>", `File that keeps the random id. Default ${code(DEFAULT_ID_FILE)}.`],
    ["--queue-file <path>", `Queue on disk. Default ${code(DEFAULT_QUEUE_FILE)}.`],
  ].map(([flag, meaning]) => [code(flag ?? ""), meaning ?? ""]);
  const body = table(["Option", "Meaning"], rows);
  return section("options", "apps/node/src/options.ts", body);
}
