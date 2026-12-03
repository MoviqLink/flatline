import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  existsSync,
  rmSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ROOT } from "../build-catalog/node-fs.ts";
import { execute } from "./execute.ts";
import { NOW, fakeDeps } from "./testkit.ts";

const ZONES = ["DE", "ES", "PT"];
const made: string[] = [];
const tmp = (): string => {
  const d = mkdtempSync(join(process.cwd(), ".cache", "live-"));
  made.push(d);
  return d;
};
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** A root with the reference files of the repository and a watch list of our own. */
function rootWith(zones: unknown): string {
  const root = tmp();
  for (const p of ["reference", "scripts/build-catalog/scenario"]) {
    mkdirSync(join(root, p), { recursive: true });
  }
  const copy = (rel: string): void => writeFileSync(join(root, rel), readFileSync(join(ROOT, rel)));
  readdirSync(join(ROOT, "reference"))
    .filter((f) => f.endsWith(".json"))
    .forEach((f) => copy(`reference/${f}`));
  copy("scripts/build-catalog/scenario/scenario.json");
  mkdirSync(join(root, "scripts/live"), { recursive: true });
  writeFileSync(join(root, "scripts/live/zones.json"), JSON.stringify(zones));
  return root;
}

const run = async (
  root: string,
  out: string,
  o: Parameters<typeof fakeDeps>[0] = { zones: ZONES },
) => {
  const logs: string[] = [];
  const code = await execute({
    root,
    outDir: out,
    now: NOW,
    deps: fakeDeps(o),
    log: (l) => logs.push(l),
  });
  return { code, logs };
};

const tree = (dir: string, base = dir): Map<string, string> => {
  const out = new Map<string, string>();
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) tree(p, base).forEach((v, k) => out.set(k, v));
    else out.set(p.slice(base.length + 1), readFileSync(p, "utf8"));
  }
  return out;
};

describe("npm run live:snapshot (execute)", () => {
  it("writes the four file groups at their fixed paths", async () => {
    const out = join(tmp(), "live-out");
    const { code } = await run(rootWith(ZONES), out);
    expect(code).toBe(0);
    const files = tree(out);
    for (const p of ["live/state.json", "api/v1/state.json", "lite/index.html"])
      expect(files.has(p)).toBe(true);
    for (const z of ZONES) {
      for (const p of [`api/v1/line/${z}.txt`, `api/v1/line/${z}.short.txt`, `lite/${z}.html`]) {
        expect(files.has(p)).toBe(true);
      }
    }
  });

  it("gives the same bytes for the same observations and the same now", async () => {
    const a = join(tmp(), "a");
    const b = join(tmp(), "b");
    await run(rootWith(ZONES), a, { zones: ZONES, dark: { ES: { share: 0.7, fromBin: 70 } } });
    await run(rootWith(ZONES), b, { zones: ZONES, dark: { ES: { share: 0.7, fromBin: 70 } } });
    const fa = tree(a);
    const fb = tree(b);
    expect([...fa.keys()]).toEqual([...fb.keys()]);
    for (const [k, v] of fa) expect(fb.get(k)).toBe(v);
  });

  it("with one source down still writes the reading and names the missing witness", async () => {
    const out = join(tmp(), "live-out");
    const { code, logs } = await run(rootWith(ZONES), out, {
      zones: ZONES,
      down: ["atlas.ripe.net"],
    });
    expect(code).toBe(0);
    expect(logs.join("\n")).toContain("ripe-atlas: no answer");
    const state = JSON.parse(tree(out).get("api/v1/state.json") as string);
    expect(state.sources["ripe-atlas"].answered).toBe(false);
    expect(state.reading.zonesNoReading).toBe(3);
  });

  it("reads the time a witness was last seen from the reading already in the folder", async () => {
    const out = join(tmp(), "live-out");
    const root = rootWith(ZONES);
    await run(root, out);
    const first = JSON.parse(tree(out).get("api/v1/state.json") as string);
    await run(root, out, { zones: ZONES, down: ["atlas.ripe.net"] });
    const second = JSON.parse(tree(out).get("api/v1/state.json") as string);
    expect(second.sources["ripe-atlas"].lastObservationAt).toBe(
      first.sources["ripe-atlas"].lastObservationAt,
    );
  });

  it("writes nothing for a watch list over the limit, and keeps the last reading", async () => {
    const out = join(tmp(), "live-out");
    await run(rootWith(ZONES), out);
    const before = tree(out);
    const many = Array.from(
      { length: 31 },
      (_, i) =>
        `${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`,
    );
    const { code, logs } = await run(rootWith(many), out);
    expect(code).toBe(1);
    expect(logs.join("\n")).toContain("30");
    expect(tree(out)).toEqual(before);
    expect(existsSync(join(out, "lite/index.html"))).toBe(true);
  });

  it("is wired in the repository: npm script and git-ignored output", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts["live:snapshot"]).toContain("scripts/live/main.ts");
    expect(readFileSync(join(ROOT, ".gitignore"), "utf8").split("\n")).toContain("live-out/");
  });
});
