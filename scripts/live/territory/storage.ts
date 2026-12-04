import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { makeTerritory } from "./dataset.ts";
import { epoch, isRow, type Entry } from "./model.ts";

type Territory = ReturnType<typeof makeTerritory>;
const checkout = fileURLToPath(new URL("../../../", import.meta.url));

function outOfCheckout(path: string) {
  const rel = relative(realpathSync(checkout), path);
  if (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
    throw new Error("The private territory output must be outside the checkout.");
}

function resolveFuture(path: string): string {
  try {
    return realpathSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return join(resolveFuture(dirname(path)), basename(path));
  }
}

function existingHistory(historyFile: string): Entry[] {
  try {
    const raw: unknown = JSON.parse(readFileSync(historyFile, "utf8"));
    if (!Array.isArray(raw)) throw new Error("Unexpected territory history.");
    return raw as Entry[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

function publishedCutoff(indexFile: string): number | null {
  try {
    const index: unknown = JSON.parse(readFileSync(indexFile, "utf8"));
    return isRow(index) ? epoch(index["cutoffAt"]) : null;
  } catch (error) {
    if (error instanceof SyntaxError || (error as NodeJS.ErrnoException).code === "ENOENT")
      return null;
    throw error;
  }
}

export function privateRoot(output: string): string {
  const path = resolveFuture(resolve(output));
  outOfCheckout(path);
  mkdirSync(path, { recursive: true, mode: 0o700 });
  const root = realpathSync(path);
  outOfCheckout(root);
  return root;
}

export function writeTerritory(
  output: string,
  update: (entries: Entry[], previousCutoff: number | null) => Territory & { entries: Entry[] },
): Territory["index"] {
  const root = privateRoot(output);
  const lock = join(root, "ingest.lock");
  mkdirSync(lock, { mode: 0o700 });
  try {
    const historyPath = join(root, "history.json");
    const version = join(root, "territory", "v1");
    const countries = join(version, "countries");
    if (resolveFuture(countries) !== countries)
      throw new Error("The generated territory directories must be inside the private output.");
    mkdirSync(countries, { recursive: true, mode: 0o700 });
    const cutoff = publishedCutoff(join(version, "index.json"));
    const { entries, index, details } = update(existingHistory(historyPath), cutoff);
    const staging = mkdtempSync(join(root, ".scratch-"));
    try {
      const put = (name: string, data: unknown, target: string) => {
        const staged = join(staging, name);
        writeFileSync(staged, JSON.stringify(data) + "\n", { mode: 0o600 });
        renameSync(staged, target);
      };
      put("history.json", entries, historyPath);
      for (const country of details)
        put(`${country.countryCode}.json`, country, join(countries, `${country.countryCode}.json`));
      put("index.json", index, join(version, "index.json"));
    } finally {
      rmSync(staging, { recursive: true });
    }
    return index;
  } finally {
    rmdirSync(lock);
  }
}
