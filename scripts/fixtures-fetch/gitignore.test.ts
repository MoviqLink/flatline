import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const lines = readFileSync(join(root, ".gitignore"), "utf8")
  .split(/\r?\n/)
  .map((l) => l.trim());

describe(".gitignore for third-party payloads", () => {
  it.each(["ioda", "ripestat"])("ignores fixtures/%s payloads and keeps its README", (name) => {
    expect(lines).toContain(`fixtures/${name}/*`);
    expect(lines).toContain(`!fixtures/${name}/README.md`);
    expect(lines.indexOf(`!fixtures/${name}/README.md`)).toBeGreaterThan(
      lines.indexOf(`fixtures/${name}/*`),
    );
  });
});
