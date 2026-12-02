// Vite plugin: serves and emits /countries.geo.json from the generated folder, so the
// generated shapes never sit in a linted folder. Generates them first when they are missing.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { GENERATED_DIR, main } from "./countries.ts";

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = resolve(WEB_ROOT, GENERATED_DIR, "countries.geo.json");
const URL_PATH = "/countries.geo.json";

function ensure(): string {
  if (!existsSync(FILE)) main(WEB_ROOT);
  return readFileSync(FILE, "utf8");
}

export function countriesPlugin(): Plugin {
  return {
    name: "flatline-countries",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split("?")[0] !== URL_PATH) return next();
        res.setHeader("Content-Type", "application/json");
        res.end(ensure());
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "countries.geo.json", source: ensure() });
    },
  };
}
