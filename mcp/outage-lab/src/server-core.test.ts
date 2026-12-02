import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { connectHarness } from "./test-support/harness.ts";
import type { TestHarness } from "./test-support/harness.ts";
import type { ToolDefinition } from "./tool-types.ts";

const echo: ToolDefinition<{ text: string; count?: number }> = {
  name: "echo",
  description: "Returns its arguments.",
  inputShape: { text: z.string(), count: z.number().int().min(0).max(5).optional() },
  handler: (args) => ({ ok: args }),
};

const boom: ToolDefinition<Record<string, never>> = {
  name: "boom",
  description: "Always throws.",
  inputShape: {},
  handler: () => {
    throw new Error("disk exploded");
  },
};

const leaky: ToolDefinition<Record<string, never>> = {
  name: "leaky",
  description: "Throws a message that holds the repository path.",
  inputShape: {},
  handler: (_args, { repoRoot }) => {
    throw new Error(`cannot read ${repoRoot}/fixtures/x.json`);
  },
};

const rejects: ToolDefinition<Record<string, never>> = {
  name: "rejects",
  description: "Rejects asynchronously with a non-Error value.",
  inputShape: {},
  handler: () => Promise.reject("nope"),
};

function textOf(result: Awaited<ReturnType<TestHarness["call"]>>): string {
  const content = result.content as { type: string; text: string }[];
  return content[0]?.text ?? "";
}

describe("server core", () => {
  let harness: TestHarness | undefined;

  afterEach(async () => {
    await harness?.close();
    harness = undefined;
  });

  it("lists the registered tools with an object input schema", async () => {
    harness = await connectHarness([echo, boom]);
    const { tools } = await harness.client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(["echo", "boom"]);
    expect(tools[0]?.inputSchema.type).toBe("object");
    expect(tools[0]?.inputSchema.properties).toHaveProperty("text");
  });

  it("returns a handler's value as one JSON text block without an error flag", async () => {
    harness = await connectHarness([echo]);
    const result = await harness.call("echo", { text: "hi", count: 2 });
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textOf(result))).toEqual({ text: "hi", count: 2 });
  });

  it("turns a thrown error into isError and keeps serving", async () => {
    harness = await connectHarness([boom, echo]);
    const failed = await harness.call("boom");
    expect(failed.isError).toBe(true);
    expect(textOf(failed)).toBe("Tool boom failed: disk exploded.");

    const next = await harness.call("echo", { text: "still here" });
    expect(next.isError).toBeFalsy();
    expect(JSON.parse(textOf(next))).toEqual({ text: "still here" });
  });

  it("turns a rejected promise with a non-Error value into isError", async () => {
    harness = await connectHarness([rejects, echo]);
    const failed = await harness.call("rejects");
    expect(failed.isError).toBe(true);
    expect(textOf(failed)).toBe("Tool rejects failed: unexpected failure.");
    expect((await harness.call("echo", { text: "ok" })).isError).toBeFalsy();
  });

  it("removes the repository absolute path from a thrown message", async () => {
    harness = await connectHarness([leaky], "/some/private/root");
    const failed = await harness.call("leaky");
    expect(failed.isError).toBe(true);
    expect(textOf(failed)).not.toContain("/some/private/root");
    expect(textOf(failed)).toContain("./fixtures/x.json");
  });

  it("rejects an argument of the wrong type, names it, and keeps serving", async () => {
    harness = await connectHarness([echo]);
    const bad = await harness.call("echo", { text: 42 });
    expect(bad.isError).toBe(true);
    expect(textOf(bad)).toMatch(/^Invalid argument "text": /);

    const good = await harness.call("echo", { text: "fine" });
    expect(good.isError).toBeFalsy();
  });

  it("names a missing required argument", async () => {
    harness = await connectHarness([echo]);
    const bad = await harness.call("echo", {});
    expect(bad.isError).toBe(true);
    expect(textOf(bad)).toContain('"text"');
  });

  it("does not run the handler when validation fails", async () => {
    let calls = 0;
    const counting: ToolDefinition<{ n: number }> = {
      name: "counting",
      description: "Counts handler runs.",
      inputShape: { n: z.number() },
      handler: () => {
        calls += 1;
        return { ok: {} };
      },
    };
    harness = await connectHarness([counting]);
    await harness.call("counting", { n: "x" });
    expect(calls).toBe(0);
    await harness.call("counting", { n: 1 });
    expect(calls).toBe(1);
  });

  it("answers an out-of-range weekOffset with the week offset error", async () => {
    const windowLike: ToolDefinition<{ weekOffset: number }> = {
      name: "windowlike",
      description: "Takes a week offset.",
      inputShape: { weekOffset: z.number().int().min(0).max(3) },
      handler: () => ({ ok: {} }),
    };
    harness = await connectHarness([windowLike]);
    const bad = await harness.call("windowlike", { weekOffset: 4 });
    expect(bad.isError).toBe(true);
    expect(textOf(bad)).toBe("Invalid weekOffset 4: must be an integer from 0 to 3.");
  });

  it("answers binCount above the limit with the bin limit error", async () => {
    const binned: ToolDefinition<{ binCount: number }> = {
      name: "binned",
      description: "Takes a bin count.",
      inputShape: { binCount: z.number().int().min(1).max(96) },
      handler: () => ({ ok: {} }),
    };
    harness = await connectHarness([binned]);
    const bad = await harness.call("binned", { binCount: 97 });
    expect(bad.isError).toBe(true);
    expect(textOf(bad)).toBe("Too many bins: limit is 96, 97 requested.");
  });

  it("answers an unknown tool name with an error and keeps serving", async () => {
    harness = await connectHarness([echo]);
    const unknown = await harness.call("missing");
    expect(unknown.isError).toBe(true);
    expect(textOf(unknown)).toBe('Unknown tool "missing".');
    expect((await harness.call("echo", { text: "a" })).isError).toBeFalsy();
  });
});
