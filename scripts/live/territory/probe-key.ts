import { createHmac, randomBytes } from "node:crypto";
import { linkSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { privateRoot } from "./storage.ts";

export type ProbeId = (id: number) => string;
export type SensorId = (
  source: "opensensemap" | "sensor-community" | "raspberry-shake",
  id: string,
) => string;

function keyFor(output: string): Buffer {
  const root = privateRoot(output);
  const keyFile = join(root, "probe-key");
  function readKey() {
    if (realpathSync(keyFile) !== keyFile) throw new Error("The probe key must be a local file.");
    const key = readFileSync(keyFile);
    if (key.length !== 32) throw new Error("Invalid private probe key.");
    return key;
  }
  let key: Buffer;
  try {
    key = readKey();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const temporary = mkdtempSync(join(root, ".probe-"));
    try {
      const candidate = join(temporary, "key");
      writeFileSync(candidate, randomBytes(32), { mode: 0o600 });
      try {
        linkSync(candidate, keyFile);
      } catch (conflict) {
        if ((conflict as NodeJS.ErrnoException).code !== "EEXIST") throw conflict;
      }
      key = readKey();
    } finally {
      rmSync(temporary, { recursive: true });
    }
  }
  return key;
}

const digest = (key: Buffer, value: string) =>
  createHmac("sha256", key).update(value).digest("hex").slice(0, 24);

export function probeIds(output: string): ProbeId {
  const key = keyFor(output);
  return (id) => `atlas:${digest(key, String(id))}`;
}

export function sensorIds(output: string): SensorId {
  const key = keyFor(output);
  return (source, id) => `${source}:${digest(key, `${source}:${id}`)}`;
}
