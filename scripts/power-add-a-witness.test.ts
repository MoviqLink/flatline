import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const power = join(root, "power", "add-a-witness");
const skillDir = join(power, "skills", "add-a-witness");
const read = (path: string): string => readFileSync(path, "utf8");

// The entry that design.md prints for `.kiro/settings/mcp.json`.
const SETTINGS_ENTRY = {
  mcpServers: {
    "outage-lab": { command: "npm", args: ["run", "mcp"], disabled: false },
  },
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    const isSource = entry.name.endsWith(".ts") && !/\.(property\.)?test\.ts$/.test(entry.name);
    return isSource ? [path] : [];
  });
}

describe("add-a-witness power: plugin.json", () => {
  const plugin = JSON.parse(read(join(power, "plugin.json"))) as {
    name: string;
    keywords: string[];
  };

  it("is named add-a-witness", () => {
    expect(plugin.name).toBe("add-a-witness");
  });

  it("has the five keywords", () => {
    expect([...plugin.keywords].sort()).toEqual(
      ["adapter", "data source", "fixtures", "registry", "witness"].sort(),
    );
  });
});

describe("add-a-witness power: SKILL.md", () => {
  const text = read(join(skillDir, "SKILL.md"));

  it("has front matter with name and description", () => {
    const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
    expect(match).not.toBeNull();
    const front = match?.[1] ?? "";
    expect(front).toMatch(/^name: add-a-witness$/m);
    expect(front).toMatch(/^description: \S/m);
  });

  it("states the six steps in order", () => {
    const patterns = [
      /Step 1\..*terms.*docs\/SOURCES\.md/i,
      /Step 2\..*fixture/i,
      /Step 3\..*parser.*never throw/i,
      /Step 4\..*registry.*family.*maximum age.*storable/i,
      /Step 5\..*contract test.*propert/i,
      /Step 6\..*validation/i,
    ];
    let from = 0;
    for (const pattern of patterns) {
      const rest = text.slice(from);
      const match = new RegExp(`^#+ ${pattern.source}.*$`, "im").exec(rest);
      expect(match, `heading for ${pattern}`).not.toBeNull();
      from += (match?.index ?? 0) + (match?.[0].length ?? 0);
    }
  });
});

describe("add-a-witness power: reference file", () => {
  const reference = read(join(skillDir, "reference.md"));

  it("lists the three payload shapes", () => {
    for (const kind of ["device", "level", "heartbeat"]) {
      expect(reference).toContain(`kind: "${kind}"`);
    }
  });

  it("names every error code of the adapter error type", () => {
    const types = read(join(root, "packages", "adapters", "src", "types.ts"));
    const union = /export type AdapterErrorCode\s*=\s*([^;]+);/.exec(types);
    expect(union).not.toBeNull();
    const codes = [...(union?.[1] ?? "").matchAll(/"([a-z_]+)"/g)].map((m) => m[1] as string);
    expect(codes.length).toBeGreaterThan(0);
    for (const code of codes) expect(reference).toContain(`\`${code}\``);
  });

  it("names no code that the adapter sources do not define", () => {
    const types = read(join(root, "packages", "adapters", "src", "types.ts"));
    const defined = new Set(
      [
        ...(/export type AdapterErrorCode\s*=\s*([^;]+);/.exec(types)?.[1] ?? "").matchAll(
          /"([a-z_]+)"/g,
        ),
      ].map((m) => m[1] as string),
    );
    const used = new Set<string>();
    for (const file of sourceFiles(join(root, "packages", "adapters", "src"))) {
      for (const m of read(file).matchAll(/\b(?:code:\s*|failure\()"([a-z_]+)"/g)) {
        used.add(m[1] as string);
      }
    }
    for (const code of used) expect(defined.has(code), `code ${code}`).toBe(true);
    const start = reference.indexOf("## Error codes");
    const section = reference.slice(start, reference.indexOf("Rules that hold", start));
    const table = [...section.matchAll(/^\| `([a-z_]+)`\s+\|/gm)].map((m) => m[1]);
    expect(table.sort()).toEqual([...defined].sort());
  });
});

describe("add-a-witness power: mcp.json", () => {
  const mcp = JSON.parse(read(join(power, "mcp.json"))) as typeof SETTINGS_ENTRY;

  it("points to the outage-lab server", () => {
    expect(Object.keys(mcp.mcpServers)).toEqual(["outage-lab"]);
    expect(mcp.mcpServers["outage-lab"].args).toContain("mcp");
  });

  it("matches the settings entry in design.md", () => {
    expect(mcp).toEqual(SETTINGS_ENTRY);
  });
});
