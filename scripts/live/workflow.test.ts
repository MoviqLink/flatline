import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const text = readFileSync(
  new URL("../../.github/workflows/live-reading.yml", import.meta.url),
  "utf8",
);
const lines = text.split("\n").filter((l) => !l.trim().startsWith("#"));
const code = lines.join("\n");
/** The job that starts the next run, down to the end of the file. */
const next = code.slice(code.indexOf("\n  next:"));

describe(".github/workflows/live-reading.yml", () => {
  it("runs every 15 minutes and on demand, and each run starts the next one", () => {
    // Four times an hour, away from the top of the hour, when the scheduler is busiest.
    expect(code).toMatch(/schedule:\s*\n\s*- cron: "7,22,37,52 \* \* \* \*"/);
    expect(code).toContain("workflow_dispatch:");
    // The scheduler may skip runs: whatever the result of a reading, the job `next` starts the
    // following one 15 minutes after its start, unless LIVE_CHAIN is off or a run already waits.
    expect(next).toContain("needs: snapshot");
    expect(next).toContain("if: ${{ always() && vars.LIVE_CHAIN != 'off' }}");
    expect(next).toContain("wait=$((STARTED + 900 - $(date +%s)))");
    const start = next.indexOf('gh api --method POST "$workflow/dispatches" -f ref=main');
    expect(start).toBeGreaterThan(next.indexOf("Another run is already waiting"));
    expect(next.indexOf("Another run is already waiting")).toBeGreaterThan(-1);
  });

  it("installs, runs the snapshot, and publishes live-out", () => {
    const at = (s: string): number => code.indexOf(s);
    expect(at("npm ci")).toBeGreaterThan(-1);
    expect(at("npm run live:snapshot")).toBeGreaterThan(at("npm ci"));
    expect(at("cd live-out")).toBeGreaterThan(at("npm run live:snapshot"));
  });

  it("publishes one commit to the branch live and writes nowhere else", () => {
    expect(code).toContain("git init -q -b live");
    const pushes = lines.filter((l) => l.includes("git push"));
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toContain("--force");
    expect(pushes[0]).toMatch(/live:refs\/heads\/live$/);
    expect(code).not.toMatch(/git push[^\n]*(main|master|HEAD)/);
    expect(code).not.toMatch(/git (commit|push)[^\n]*--amend/);
    expect((code.match(/git commit/g) ?? []).length).toBe(1);
  });

  it("asks for write access to contents; the job that starts the next run may only start workflows", () => {
    expect(code).toMatch(/permissions:\s*\n\s*contents: write\s*\n\s*\n/);
    expect(code.match(/permissions:/g)).toHaveLength(2);
    expect(next).toMatch(/permissions:\s*\n\s*actions: write\s*\n\s*steps:/);
    // It runs no code of the repository.
    expect(next).not.toMatch(/checkout|npm |git /);
  });
});
