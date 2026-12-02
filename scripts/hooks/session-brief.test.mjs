import { afterEach, describe, expect, it } from "vitest";
import { countTasks } from "./session-brief.mjs";
import { REAL_ROOT, runHook, tempRepo } from "./testkit.mjs";

let repo;
afterEach(() => repo?.dispose());

const start = (root) =>
  runHook("session-brief.mjs", {
    root,
    stdin: JSON.stringify({ hook_event_name: "SessionStart" }),
  });

describe("session-brief", () => {
  it("prints the last commit, spec progress and the scoreboard headline", () => {
    repo = tempRepo({
      ".kiro/specs/alpha/tasks.md":
        "- [x] 1.1 a\n- [ ] 1.2 b\n  - [x] 1.2.1 c\n- [ ]* 2 optional\n",
      ".kiro/specs/beta/requirements.md": "text\n",
      "validation/scoreboard.json": JSON.stringify({ headline: "12 of 14 events detected" }),
    });
    repo.git("add", "-A");
    repo.git("commit", "-q", "-m", "First commit");
    const { code, stdout } = start(repo.root);
    const lines = stdout.trim().split("\n");
    expect(code).toBe(0);
    expect(lines[0]).toMatch(/^Last commit: [0-9a-f]+ \d{4}-\d{2}-\d{2} First commit$/);
    expect(lines).toContain("Spec alpha: 2/4 tasks done");
    expect(lines).toContain("Spec beta: no tasks.md yet");
    expect(lines).toContain("Scoreboard: 12 of 14 events detected");
  });

  it("says so when there is no commit, no spec and no scoreboard", () => {
    repo = tempRepo();
    const lines = start(repo.root).stdout.trim().split("\n");
    expect(lines).toEqual([
      "Last commit: none",
      "Specs: none",
      "Scoreboard: not generated yet (npm run validate)",
    ]);
  });

  it("never prints more than 15 lines", () => {
    const files = {};
    for (let i = 0; i < 30; i++)
      files[`.kiro/specs/s${String(i).padStart(2, "0")}/tasks.md`] = "- [ ] a\n";
    repo = tempRepo(files);
    const lines = start(repo.root).stdout.trim().split("\n");
    expect(lines.length).toBeLessThanOrEqual(15);
    expect(lines.at(-1)).toMatch(/more lines omitted/);
  });

  it("works on this repository and takes under two seconds", () => {
    const t0 = performance.now();
    const { code, stdout } = start(REAL_ROOT);
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(code).toBe(0);
    expect(stdout).toMatch(/Spec workspace: \d+\/\d+ tasks done/);
  });

  it("counts done over total", () => {
    expect(countTasks("- [x] a\n- [X] b\n- [ ] c\n* [ ] d\nplain\n")).toEqual({
      done: 2,
      total: 4,
    });
  });
});
