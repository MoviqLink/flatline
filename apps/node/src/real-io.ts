/** The real IO of the node: files, a shell command, stdin, the clock and `fetch`. */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import type { CliIO } from "./cli.ts";
import { fetchDelivery } from "./delivery.ts";
import { NODE_SETTINGS } from "./settings.ts";
import { isLocalUpsName } from "./nut-power.ts";

const sleep = (seconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000));

export function realIO(): CliIO {
  let stopped = false;
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      stopped = true;
    });
  }
  return {
    stdin: process.stdin,
    stderr: process.stderr,
    now: () => Date.now() / 1000,
    nextPoll: async () => {
      await sleep(NODE_SETTINGS.pollSeconds.value);
      return !stopped;
    },
    readText: (path) => {
      try {
        return readFileSync(path, "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    writeText: (path, text) => {
      const temporary = `${path}.${randomUUID()}.tmp`;
      try {
        writeFileSync(temporary, text, { mode: 0o600, flag: "wx" });
        renameSync(temporary, path);
      } catch (error) {
        try {
          unlinkSync(temporary);
        } catch {
          // A failed creation has no temporary file to remove.
        }
        throw error;
      }
    },
    runCommand: (command) => spawnSync(command, { shell: true, stdio: "ignore" }).status,
    readNutStatus: (name) => {
      if (!isLocalUpsName(name)) return null;
      const result = spawnSync("upsc", [`${name}@127.0.0.1`, "ups.status"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: NODE_SETTINGS.nutTimeoutSeconds.value * 1000,
        killSignal: "SIGKILL",
        maxBuffer: NODE_SETTINGS.nutStatusMaxBytes.value,
      });
      return result.status === 0 && result.error === undefined ? result.stdout : null;
    },
    delivery: (url) => fetchDelivery(url, NODE_SETTINGS.deliverTimeoutSeconds.value),
  };
}
