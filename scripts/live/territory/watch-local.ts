import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { privateRoot } from "./storage.ts";

const INTERVAL_MS = 15 * 60 * 1000;
const READY = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})Z\.json$/;
const ingest = fileURLToPath(new URL("ingest.ts", import.meta.url));
const [output, inbox, flag] = process.argv.slice(2);
if (!output || !inbox || (flag !== undefined && flag !== "--once"))
  throw new Error("Usage: node scripts/live/territory/watch-local.ts OUTPUT INBOX [--once]");
const root = privateRoot(output);
const source = resolve(inbox);
const receipts = join(root, "watch-local-batches");
mkdirSync(receipts, { recursive: true, mode: 0o700 });

function isoFromFilename(name: string): string {
  const match = READY.exec(name);
  if (!match) throw new Error("Invalid batch filename.");
  const iso = `${match[1]}T${match[2]}:${match[3]}:${match[4]}Z`;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== iso.replace("Z", ".000Z"))
    throw new Error("Invalid batch UTC cut-off.");
  return iso;
}

function apply() {
  const received = new Set(readdirSync(receipts));
  const names = readdirSync(source, { withFileTypes: true })
    .filter((entry) => entry.isFile() && READY.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  const failed: unknown[] = [];
  for (const name of names) {
    try {
      const manifest = join(source, name);
      const digest = createHash("sha256")
        .update(name)
        .update("\0")
        .update(readFileSync(manifest))
        .digest("hex");
      if (received.has(digest)) continue;
      execFileSync(
        process.execPath,
        [ingest, root, isoFromFilename(name), manifest, "--keep-cutoff"],
        { stdio: "inherit" },
      );
      const temporary = join(receipts, `.${digest}.${process.pid}.tmp`);
      writeFileSync(temporary, JSON.stringify({ manifest: name }) + "\n", { mode: 0o600 });
      renameSync(temporary, join(receipts, digest));
    } catch (error) {
      failed.push(error);
    }
  }
  if (failed.length > 0)
    throw new AggregateError(failed, "One or more local batches could not be imported.");
}

while (true) {
  try {
    apply();
  } catch (error) {
    if (flag === "--once") throw error;
    console.error("Failed local batches will be retried after fifteen minutes.");
  }
  if (flag === "--once") break;
  await sleep(INTERVAL_MS);
}
