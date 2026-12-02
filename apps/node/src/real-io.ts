/** The real IO of the node: files, a shell command, stdin, the clock and `fetch`. */
import { spawnSync } from "node:child_process";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import type { CliIO } from "./cli.ts";
import { fetchDelivery } from "./delivery.ts";
import { NODE_SETTINGS } from "./settings.ts";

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
      const temporary = `${path}.tmp`;
      writeFileSync(temporary, text, { mode: 0o600 });
      renameSync(temporary, path);
    },
    runCommand: (command) => spawnSync(command, { shell: true, stdio: "ignore" }).status,
    delivery: (url) => fetchDelivery(url, NODE_SETTINGS.deliverTimeoutSeconds.value),
  };
}
