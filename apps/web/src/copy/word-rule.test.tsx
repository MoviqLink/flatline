// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { findForbiddenWords, KindLabel, Quote } from "./word-rule.js";

describe("findForbiddenWords", () => {
  it("finds words in plain copy, in any letter case", () => {
    const { container } = render(<p>A Blackout and a POWER OUTAGE, a power outage.</p>);
    expect(findForbiddenWords(container)).toEqual(["Blackout", "POWER OUTAGE", "power outage"]);
    expect(findForbiddenWords("blackout")).toEqual(["blackout"]);
  });
  it("ignores text inside KindLabel and Quote", () => {
    const { container } = render(
      <div>
        <KindLabel text="Power outage confirmed" />
        <Quote text="a total blackout" />
      </div>,
    );
    expect(findForbiddenWords(container)).toEqual([]);
    expect(container.querySelector('[data-verbatim="kind-label"]')?.textContent).toBe(
      "Power outage confirmed",
    );
  });
  it("still finds a word next to a marked element", () => {
    const { container } = render(
      <p>
        blackout <KindLabel text="blackout" />
      </p>,
    );
    expect(findForbiddenWords(container)).toHaveLength(1);
  });
});
