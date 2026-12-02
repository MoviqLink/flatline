// The Engine_Statistics_Table must not reach a Worker or browser bundle (Requirement 41.10).
// Bundles with rolldown, the bundler of Vite, from the engine source, with the scratch entry
// in .cache/.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));

async function bundle(importName: string): Promise<string> {
  const dir = `${root}.cache/bundle-leak`;
  mkdirSync(dir, { recursive: true });
  const entry = `${dir}/entry-${importName}.ts`;
  writeFileSync(
    entry,
    `import { ${importName} } from "${root}packages/engine/src/index.ts";\nconsole.log(${importName});\n`,
  );
  const out = await build({ input: entry, write: false, logLevel: "silent" });
  return out.output.map((o) => ("code" in o ? o.code : "")).join("\n");
}

describe("bundle leak", () => {
  it("keeps the table out of a bundle that imports another name from the engine", async () => {
    const code = await bundle("probeStatistic");
    expect(code).toContain("20"); // the bundle is not empty
    expect(code).not.toContain("ES.peakShare");
    expect(code).not.toContain("ENGINE_STATISTICS_TABLE");
    expect(code).not.toContain("statistics-table-writer");
  });

  it("puts the table in a bundle that imports engineStatisticsFor (the check can fail)", async () => {
    const code = await bundle("engineStatisticsFor");
    expect(code).toContain("ES.peakShare");
  });
});
