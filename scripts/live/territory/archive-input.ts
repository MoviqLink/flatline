import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";

export function readText(path: string | URL): string {
  const bytes =
    typeof path === "string" && path.endsWith(".bz2")
      ? execFileSync("/usr/bin/bzip2", ["-dc", resolve(path)], { maxBuffer: 96 * 1024 * 1024 })
      : readFileSync(path);
  const buffer = bytes[0] === 31 && bytes[1] === 139 ? gunzipSync(bytes) : bytes;
  return buffer.toString("utf8");
}

export const readFile = (path: string | URL): unknown => JSON.parse(readText(path)) as unknown;
