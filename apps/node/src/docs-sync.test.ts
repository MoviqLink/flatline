/** The committed docs/NODE.md must equal the generator output and state what the spec requires. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildNodeDoc } from "./build-node-doc.ts";
import { NODE_SETTINGS } from "./settings.ts";

const PATH = fileURLToPath(new URL("../../../docs/NODE.md", import.meta.url));
const committed = (): string => readFileSync(PATH, "utf8");

/** Rows of the settings table between its generated markers: name and default. */
function documentedDefaults(text: string): Map<string, string> {
  const body = text
    .split("<!-- begin generated: settings.")[1]
    ?.split("<!-- end generated: settings")[0];
  const rows = (body ?? "").split("\n").filter((l) => l.startsWith("| `"));
  const cells = rows.map((l) => l.split("|").map((c) => c.trim()));
  return new Map(cells.map((c) => [(c[1] ?? "").replace(/`/g, ""), c[2] ?? ""]));
}

describe("docs/NODE.md", () => {
  it("equals the output of the generator", () => {
    expect(committed()).toBe(buildNodeDoc());
  });

  it("says the Worker has no sentinel intake, not that the Worker is unbuilt", () => {
    expect(committed()).toContain("The Worker has no sentinel intake yet.");
    expect(committed()).not.toContain("are not built either");
  });

  it("has the reference-design heading below the title", () => {
    const top = committed().split("\n").slice(0, 12).join("\n");
    expect(top).toMatch(/^## Reference design, not built$/m);
  });

  it("has the Not built heading with both items and the user's decision", () => {
    const text = committed();
    const cut = text.split(/^## Not built$/m)[1] ?? "";
    expect(cut).toMatch(/^- The node's compact report line\.$/m);
    expect(cut).toMatch(/^- The node's radio output\.$/m);
    expect(cut).toMatch(/delivers to a URL and keeps a disk queue only/);
  });

  it("states every default as NODE_SETTINGS holds it", () => {
    const documented = documentedDefaults(committed());
    for (const [name, setting] of Object.entries(NODE_SETTINGS)) {
      expect(documented.get(name)).toBe(String(setting.value));
    }
  });

  it("holds no word that claims a measurement or a field test", () => {
    expect(committed()).not.toMatch(/\bmeasured\b|field[- ]test|tested (in|on) the field|bench/i);
  });

  it("holds no brand-like word", () => {
    const brands =
      /raspberry|arduino|esp32|esp8266|stm32|beagle|orange pi|rock64|victron|tesla|samsung|lora|meshtastic|aprs|ax\.?25|winlink/i;
    expect(committed()).not.toMatch(brands);
  });
});
