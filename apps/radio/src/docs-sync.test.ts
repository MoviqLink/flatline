/** The committed docs/RADIO.md must equal the generator output and agree with the token list. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TOKEN_LIST } from "@flatline/compact";
import { describe, expect, it } from "vitest";
import { buildRadioDoc } from "./build-radio-doc.ts";

const PATH = fileURLToPath(new URL("../../../docs/RADIO.md", import.meta.url));
const committed = (): string => readFileSync(PATH, "utf8");

/** First column of the token table, between its generated markers. */
function documentedTokens(text: string): string[] {
  const body = text
    .split("<!-- begin generated: tokens.")[1]
    ?.split("<!-- end generated: tokens")[0];
  const rows = (body ?? "").split("\n").filter((l) => l.startsWith("| `"));
  return rows.map((l) => (l.split("|")[1] ?? "").trim().replace(/^`|`$/g, ""));
}

describe("docs/RADIO.md", () => {
  it("equals the output of the generator", () => {
    expect(committed()).toBe(buildRadioDoc());
  });

  it("lists exactly the tokens of TOKEN_LIST", () => {
    const listed = TOKEN_LIST.map((t) => t.token);
    const documented = documentedTokens(committed());
    expect(listed.filter((t) => !documented.includes(t))).toEqual([]);
    expect(documented.filter((t) => !listed.includes(t))).toEqual([]);
  });

  it("states near the top that it is not tested on air", () => {
    const top = committed().split("\n").slice(0, 12).join("\n");
    expect(top).toMatch(/^## Not tested on air$/m);
  });

  it("states the station and band rule duties, the CREDITS word and the unchecked rules", () => {
    const text = committed();
    expect(text).toMatch(/holds no radio/);
    expect(text).toMatch(/verified nothing about the rules of any country/);
    expect(text).toMatch(/`CREDITS`/);
  });

  it("holds no brand-like word", () => {
    const brands =
      /meshtastic|lora|aprs|ax\.?25|direwolf|kiss|winlink|baofeng|raspberry|arduino|esp32/i;
    expect(committed()).not.toMatch(brands);
  });
});
