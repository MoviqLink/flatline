// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readSource } from "./read-source";
import { TOKENS } from "./tokens";

describe("hatch data URI", () => {
  it("strokes with the --stale token, url-encoded", () => {
    const css = readSource("base.css");
    const uri = /\.hatched\s*{[^}]*url\("data:image\/svg\+xml,([^"]+)"\)/.exec(css)?.[1] ?? "";
    const stroke = /stroke='([^']+)'/.exec(uri)?.[1] ?? "";
    expect(stroke.toLowerCase()).toBe(encodeURIComponent(TOKENS["--stale"]).toLowerCase());
  });
});
