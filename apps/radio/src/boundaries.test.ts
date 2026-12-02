/** Static checks: no radio library, no disk write of queries or senders, no new dependency. */
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL(".", import.meta.url));
const PACKAGE = fileURLToPath(new URL("../package.json", import.meta.url));

function sources(dir: string): { path: string; text: string }[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = `${dir}${e.name}`;
    if (e.isDirectory()) return e.name === "test-support" ? [] : sources(`${path}/`);
    if (!e.name.endsWith(".ts") || e.name.includes(".test.")) return [];
    return [{ path: e.name, text: readFileSync(path, "utf8") }];
  });
}

describe("apps/radio boundaries", () => {
  const files = sources(SRC);

  it("imports no radio, serial or modem library", () => {
    const bad =
      /from "[^"]*(serialport|modem|bluetooth|usb|hamlib|ax25|rtlsdr|node:net|node:dgram)[^"]*"/i;
    expect(files.filter((f) => bad.test(f.text)).map((f) => f.path)).toEqual([]);
  });

  it("writes no query text or sender address to disk, stderr or a log", () => {
    const bad = /\b(writeFile|appendFile|createWriteStream|console\.|syslog)\b/;
    expect(files.filter((f) => bad.test(f.text)).map((f) => f.path)).toEqual([]);
    const stderrUses = files
      .filter((f) => /stderr\.write|process\.stderr/.test(f.text))
      .map((f) => f.path);
    expect(stderrUses).toEqual(["cli.ts"]);
  });

  it("adds no runtime dependency", () => {
    const pkg = JSON.parse(readFileSync(PACKAGE, "utf8")) as Record<string, unknown>;
    expect(pkg["dependencies"]).toBeUndefined();
  });
});
