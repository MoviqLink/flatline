// Generates the "MCP" section of docs/KIRO.md from real Outage Lab tool output.
//   npm run mcp:docs            writes the section between its marker comments
//   npm run mcp:docs -- --stdout  prints it instead of writing
// Inputs: mcp/outage-lab (served in memory), reference/, fixtures/, validation/scoreboard.json
// (when present) and .kiro/settings/mcp.json (read only, never written).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { format, resolveConfig } from "prettier";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { resolveRepoRoot } from "../mcp/outage-lab/src/repo-root.ts";
import { createServer } from "../mcp/outage-lab/src/server.ts";
import { createFilteredRepo } from "../mcp/outage-lab/src/test-support/fixture-repo.ts";

export const START_MARKER = "<!-- mcp-docs:start -->";
export const END_MARKER = "<!-- mcp-docs:end -->";

const MAX_ITEMS = 3;
const MAX_STRING = 160;
const RESTRICTED_FIXTURES = WITNESS_REGISTRY.filter((w) => !w.storable).map((w) => w.id);

interface Example {
  tool: string;
  note: string;
  args: Record<string, unknown>;
}

/** One real call per tool, all for the iberia event where the tool takes an event. */
const EXAMPLES: readonly Example[] = [
  { tool: "list_events", note: "Lists the replayable events and what is on disk.", args: {} },
  { tool: "list_witnesses", note: "Lists the witness registry.", args: {} },
  {
    tool: "window",
    note: "Five-minute bins of one witness in one zone (three bins shown).",
    args: { event: "iberia", zone: "ES", witness: "ripe-atlas", weekOffset: 0, binCount: 3 },
  },
  {
    tool: "target",
    note: "The independent reference values and the METHOD.md section behind them.",
    args: { event: "iberia" },
  },
  {
    tool: "compare",
    note: "The engine's value against the reference, within the tolerance.",
    args: { event: "iberia", statistic: "peakShare" },
  },
  {
    tool: "scoreboard",
    note: "The validation scoreboard, in whatever state the repository has.",
    args: {},
  },
];

/** Cuts long lists, objects and strings so an example stays readable. Pure. */
export function shorten(value: unknown): unknown {
  if (typeof value === "string") {
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}...` : value;
  }
  if (Array.isArray(value)) {
    const head = value.slice(0, MAX_ITEMS).map(shorten);
    return value.length > MAX_ITEMS ? [...head, `... ${value.length - MAX_ITEMS} more`] : head;
  }
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value);
    const out: Record<string, unknown> = {};
    for (const [key, item] of entries.slice(0, 12)) out[key] = shorten(item);
    if (entries.length > 12) out["..."] = `${entries.length - 12} more keys`;
    return out;
  }
  return value;
}

function scrubPaths(text: string, repoRoot: string): string {
  return text.split(repoRoot).join(".");
}

async function callTools(
  repoRoot: string,
): Promise<Map<string, { isError: boolean; text: string }>> {
  const server = createServer(repoRoot);
  const client = new Client({ name: "mcp-docs", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  const results = new Map<string, { isError: boolean; text: string }>();
  try {
    for (const example of EXAMPLES) {
      const result = await client.callTool({ name: example.tool, arguments: example.args });
      const content = result.content as { type: string; text?: string }[];
      results.set(example.tool, {
        isError: result.isError === true,
        text: content.map((block) => block.text ?? "").join("\n"),
      });
    }
  } finally {
    await client.close();
    await server.close();
  }
  return results;
}

/** Formats JSON the way the repository's Prettier configuration does, so `npm run lint` passes. */
async function prettyJson(value: unknown, repoRoot: string): Promise<string> {
  const options = (await resolveConfig(join(repoRoot, "docs", "KIRO.md"))) ?? {};
  const formatted = await format(JSON.stringify(value), { ...options, parser: "json" });
  return formatted.trimEnd();
}

async function renderAnswer(text: string, repoRoot: string): Promise<string> {
  // retrievedAt is the time of the last `npm run validate`, so it would make this sample stale
  // after every validation run. It is shown as a fixed marker.
  const clean = scrubPaths(text, repoRoot).replace(
    /("retrievedAt"\s*:\s*)"[^"]*"/g,
    '$1"<time of the last validate run>"',
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(clean);
  } catch {
    return clean;
  }
  return prettyJson(shorten(parsed), repoRoot);
}

function renderConfig(repoRoot: string): string[] {
  const file = join(repoRoot, ".kiro", "settings", "mcp.json");
  if (!existsSync(file)) {
    return [
      "`.kiro/settings/mcp.json` is not in the repository. The maintainer creates it and points the server at `npm run mcp`.",
    ];
  }
  return [
    "Contents of `.kiro/settings/mcp.json`:",
    "",
    "```json",
    readFileSync(file, "utf8").trim(),
    "```",
  ];
}

/** Renders the whole section, markers included. */
export async function renderMcpSection(repoRoot: string = resolveRepoRoot()): Promise<string> {
  const publicRepo = createFilteredRepo({
    sourceRoot: repoRoot,
    hideFixtures: RESTRICTED_FIXTURES,
  });
  const results = await callTools(publicRepo.root).finally(publicRepo.cleanup);
  const lines: string[] = [
    START_MARKER,
    "<!-- Generated by scripts/mcp-docs.ts. Inputs: mcp/outage-lab (in-memory), reference/, fixtures/, validation/scoreboard.json, .kiro/settings/mcp.json. Run `npm run mcp:docs` to refresh. Do not edit by hand. -->",
    "",
    "## MCP",
    "",
    "Outage Lab is an MCP server (`mcp/outage-lab`, started with `npm run mcp`). It gives the agent real data windows, the reference targets and the engine's own figures, so a witness or a statistic is built against recorded data and not against memory. Every answer below was produced by the tool using the fixtures permitted for redistribution. Long lists are cut to three items.",
    "",
  ];
  for (const example of EXAMPLES) {
    const result = results.get(example.tool);
    lines.push(`### \`${example.tool}\``, "", example.note, "", "Arguments:", "", "```json");
    lines.push(await prettyJson(example.args, repoRoot), "```", "");
    lines.push(result?.isError === true ? "Answer (error):" : "Answer:", "", "```json");
    lines.push(await renderAnswer(result?.text ?? "", repoRoot), "```", "");
  }
  lines.push("### Client configuration", "", ...renderConfig(repoRoot), "", END_MARKER);
  return lines.join("\n");
}

/** Replaces the section between the markers, or appends it when there are none. */
export function applySection(document: string, section: string): string {
  const start = document.indexOf(START_MARKER);
  const end = document.indexOf(END_MARKER);
  if (start !== -1 && end > start) {
    return document.slice(0, start) + section + document.slice(end + END_MARKER.length);
  }
  return `${document.replace(/\s*$/, "")}\n\n${section}\n`;
}

if (import.meta.main) {
  const repoRoot = resolveRepoRoot();
  const section = await renderMcpSection(repoRoot);
  if (process.argv.includes("--stdout")) {
    console.log(section);
  } else {
    const target = join(repoRoot, "docs", "KIRO.md");
    writeFileSync(target, applySection(readFileSync(target, "utf8"), section));
    console.log("wrote the MCP section of docs/KIRO.md");
  }
}
