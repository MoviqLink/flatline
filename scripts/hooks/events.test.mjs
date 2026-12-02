// The files in scripts/hooks/events/ must have the event shapes the client really sends, as
// recorded in .cache/hooks/events/*.last.json (see docs/KIRO.md, "Observed event shapes").
// Guessed shapes hid the lint-on-save bug; this test keeps them from coming back.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = join(dirname(fileURLToPath(import.meta.url)), "events");
const names = readdirSync(dir)
  .filter((n) => n.endsWith(".json"))
  .sort();
const load = (name) => JSON.parse(readFileSync(join(dir, name), "utf8"));

/** Top-level keys per hook_event_name, as observed. */
const EVENT_KEYS = {
  PostFileSave: ["cwd", "file_path", "hook_event_name", "session_id"],
  PreToolUse: ["cwd", "hook_event_name", "session_id", "tool_input", "tool_name"],
  Stop: ["cwd", "hook_event_name", "session_id"],
  SessionStart: ["hook_event_name"],
};

/** tool_input keys per tool_name, as observed. Other tools were not observed. */
const TOOL_INPUT_KEYS = {
  fs_write: ["path", "text"],
  str_replace: ["newStr", "oldStr", "path", "replace_all"],
};

/** Events whose tool_input was not observed. They carry a _note saying so. */
const UNOBSERVED = new Set(["pre-read-reference.json", "pre-shell.json"]);

const SESSION_ID = "sess_00000000-0000-0000-0000-000000000000";

describe("recorded events in scripts/hooks/events/", () => {
  it("include every observed event type", () => {
    const seen = new Set(names.map((n) => load(n).hook_event_name));
    expect([...seen].sort()).toEqual(Object.keys(EVENT_KEYS).sort());
  });

  it.each(names)("%s has an observed event shape", (name) => {
    const event = load(name);
    const keys = EVENT_KEYS[event.hook_event_name];
    expect(keys, `unknown hook_event_name ${event.hook_event_name}`).toBeDefined();
    const own = Object.keys(event).filter((k) => !(UNOBSERVED.has(name) && k === "_note"));
    expect(own.sort()).toEqual(keys);
    if ("session_id" in event) expect(event.session_id).toBe(SESSION_ID);
    if ("cwd" in event) expect(event.cwd).toBe("$ROOT");
    if ("file_path" in event) expect(event.file_path).toMatch(/^\$ROOT\//);
  });

  it.each(names)("%s uses an observed tool_input shape or says it was not observed", (name) => {
    const event = load(name);
    if (event.hook_event_name !== "PreToolUse") return;
    if (UNOBSERVED.has(name)) {
      expect(typeof event._note).toBe("string");
      return;
    }
    const keys = TOOL_INPUT_KEYS[event.tool_name];
    expect(keys, `unobserved tool_name ${event.tool_name}`).toBeDefined();
    expect(Object.keys(event.tool_input).sort()).toEqual(keys);
    expect(event.tool_input.path).toMatch(/^\$ROOT\//);
  });

  it("contain none of the guessed fields", () => {
    for (const name of names) {
      const text = readFileSync(join(dir, name), "utf8");
      expect(text, name).not.toContain('"file_text"');
      expect(text, name).not.toContain('"filePath"');
      expect(text, name).not.toMatch(/"hook_event_name":\s*"[a-z]/);
    }
  });
});
