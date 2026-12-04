import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import type { Plugin } from "vite";
import { replayPowerFiles } from "./replay-power.ts";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));

export function replayPowerPlugin(): Plugin {
  let files: ReturnType<typeof replayPowerFiles> | undefined;
  const get = () =>
    (files ??= existsSync(join(ROOT, "catalog/index.json")) ? replayPowerFiles(ROOT) : new Map());
  return {
    name: "flatline-replay-power",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split("?")[0]?.slice(1);
        if (!path?.startsWith("replay-power/")) return next();
        const json = get().get(path);
        response.setHeader("Content-Type", "application/json");
        response.statusCode = json === undefined ? 404 : 200;
        response.end(json);
      });
    },
    generateBundle() {
      for (const [fileName, source] of get()) this.emitFile({ type: "asset", fileName, source });
    },
  };
}
