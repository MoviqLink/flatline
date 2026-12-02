/** The node as a real child process, with the link down (a closed local port). */
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const MAIN = fileURLToPath(new URL("./main.ts", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "flatline-node-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function runNode(args: string[], input: string): Promise<{ code: number | null; err: string }> {
  return new Promise((resolve) => {
    const child = spawn("node", [MAIN, ...args], { stdio: ["pipe", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (c: Buffer) => (err += c.toString()));
    child.on("close", (code) => resolve({ code, err }));
    child.stdin.end(input);
  });
}

describe("node as a child process", () => {
  it("queues on disk when the link is down, and a restart keeps the id and the queue", async () => {
    const idFile = join(dir, "id");
    const queueFile = join(dir, "queue.ndjson");
    const base = ["--power-stdin", "--zone", "ES", "--id-file", idFile, "--queue-file", queueFile];
    const deliver = ["--deliver", "http://127.0.0.1:9/in"];
    const first = await runNode([...base, ...deliver], "1\n0\n0\n0\n");
    expect(first.code).toBe(0);
    const id = readFileSync(idFile, "utf8").trim();
    const rows = () => readFileSync(queueFile, "utf8").trim().split("\n");
    const kinds = rows().map((l) => (JSON.parse(l) as { kind: string }).kind);
    expect(kinds).toEqual(["beat", "change"]);
    const second = await runNode([...base, ...deliver], "1\n");
    expect(second.code).toBe(0);
    expect(rows()).toHaveLength(3);
    expect(readFileSync(idFile, "utf8").trim()).toBe(id);
    expect(first.err + second.err).not.toContain(id);
    expect(first.err + second.err).not.toMatch(/\bES\b/);
  }, 30_000);

  it("exits 2 when --deliver is missing", async () => {
    const r = await runNode(["--power-stdin", "--zone", "ES"], "");
    expect(r.code).toBe(2);
    expect(r.err).toContain("usage: main.ts");
  });
});
