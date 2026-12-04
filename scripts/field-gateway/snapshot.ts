import { randomUUID } from "node:crypto";
import { readFile, rename, stat, writeFile, unlink } from "node:fs/promises";
import { validateStateFile, type StateFile } from "@flatline/catalog-types";

const MAX_BYTES = 8 * 1024 * 1024;
function parse(text: string, now: number): StateFile {
  const validated = validateStateFile(JSON.parse(text));
  if (!validated.ok) throw new Error("Unusable snapshot");
  const t = Date.parse(validated.value.reading.generatedAt) / 1000;
  if (!Number.isFinite(t) || t > now || validated.value.reading.staleAfterSeconds <= 0)
    throw new Error("Invalid observation clock");
  return validated.value;
}
async function boundedBody(response: Response): Promise<string> {
  if (!response.ok || !response.body) throw new Error("Snapshot unavailable");
  const reader = response.body.getReader(),
    chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      bytes += result.value.byteLength;
      if (bytes > MAX_BYTES) {
        await reader.cancel();
        throw new Error("Snapshot too large");
      }
      chunks.push(result.value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString("utf8");
}

export class SnapshotCache {
  readonly path: string;
  state: StateFile | null = null;
  sync: "local-only" | "waiting" | "ok" | "failed" = "local-only";
  lastAttempt: string | null = null;
  lastSuccess: string | null = null;
  constructor(path: string) {
    this.path = path;
  }
  async load(now: number) {
    try {
      if ((await stat(this.path)).size <= MAX_BYTES) {
        this.state = parse(await readFile(this.path, "utf8"), now);
      }
    } catch {
      /* An empty node can still expose its own UPS reading. */
    }
  }
  async refresh(url: URL, now: number, fetcher: typeof fetch = fetch) {
    this.lastAttempt = new Date(now * 1000).toISOString();
    const temporary = this.path + "." + randomUUID() + ".tmp";
    try {
      const body = await boundedBody(
        await fetcher(url, {
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          headers: { accept: "application/json" },
        }),
      );
      const next = parse(body, now);
      if (
        this.state &&
        Date.parse(next.reading.generatedAt) < Date.parse(this.state.reading.generatedAt)
      )
        throw new Error("Older snapshot");
      await writeFile(temporary, body, { mode: 0o600, flag: "wx" });
      await rename(temporary, this.path);
      this.state = next;
      this.sync = "ok";
      this.lastSuccess = this.lastAttempt;
    } catch {
      this.sync = "failed";
      await unlink(temporary).catch(() => {});
    }
  }
}
