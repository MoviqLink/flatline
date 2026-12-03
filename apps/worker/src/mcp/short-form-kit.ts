// Test kit of the short forms: a state file of 27 zones and a call of one tool.
import { expect } from "vitest";
import { stateFile } from "../../../../packages/catalog-types/src/state-testkit.js";
import type { Loose } from "../../../../packages/catalog-types/src/state-testkit.js";
import { makeHandler } from "../index.js";
import { GENERATED_EPOCH, fakeEnv, fakeOrigin } from "../test-support.js";

export const codes = Array.from(
  { length: 27 },
  (_, i) => `${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`,
);

export function bigState(levels: Record<string, string> = {}): Loose {
  const file = stateFile();
  const es = file["zones"]["ES"] as Loose;
  file["zones"] = Object.fromEntries(
    codes.map((c) => [
      c,
      {
        ...es,
        name: `Zone ${c}`,
        level: levels[c] ?? "none",
        kind:
          levels[c] === undefined
            ? null
            : {
                value: "electrical",
                label: "power",
                statistic: 1,
                lowerThreshold: -1,
                upperThreshold: 1,
              },
        since: levels[c] === undefined ? null : 1200,
        line:
          levels[c] === undefined
            ? null
            : `FL1 ${c} 20261203T1000Z CONFIRMED KIND=ELECTRICAL P0.93 D0.15 I0.11-0.19 B3`,
        supportingBlocks: levels[c] === undefined ? [] : ["probes", "grid", "routes"],
      },
    ]),
  );
  return file;
}

export async function answer(state: unknown, name: string, args: unknown): Promise<Loose> {
  const handle = makeHandler(
    fakeOrigin({ "/api/v1/state.json": JSON.stringify(state) }),
    () => GENERATED_EPOCH + 60,
  );
  const res = await handle(
    new Request("https://site.test/mcp", {
      method: "POST",
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    }),
    fakeEnv(),
  );
  const body = (await res.json()) as {
    result: { structuredContent: Loose; content: { text: string }[] };
  };
  expect(JSON.parse(body.result.content[0]?.text ?? "{}")).toEqual(body.result.structuredContent);
  return body.result.structuredContent;
}

export const size = (x: unknown): number => JSON.stringify(x).length;
