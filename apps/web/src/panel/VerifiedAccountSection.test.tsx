// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import type { ReplayBundle } from "@flatline/catalog-types";
import { afterEach, describe, expect, it } from "vitest";
import { findForbiddenWords } from "../copy/word-rule.js";
import { BundleProvider, useBundle } from "../data/BundleContext.js";
import { FigureModeProvider } from "../shell/figure-mode.js";
import {
  iberiaTestBundle,
  iberiaTestBundleDiffers,
  ACCOUNT_DIFFERS,
} from "../test-support/iberia-test-bundle.js";
import { RightPanel } from "./RightPanel.js";
import { VerifiedAccountSection } from "./VerifiedAccountSection.js";

afterEach(cleanup);
const show = (account: ReplayBundle["verifiedAccount"]): HTMLElement => {
  const { container } = render(
    <VerifiedAccountSection account={account} timeZone="Europe/Madrid" />,
  );
  return container.querySelector('[data-panel="verified-account"]') as HTMLElement;
};
const q = (el: HTMLElement, key: string): string | undefined =>
  el.querySelector(`[data-account="${key}"]`)?.textContent ?? undefined;

describe("VerifiedAccountSection", () => {
  it("shows a match with grade, quote marker, link and the reference label", () => {
    const el = show(iberiaTestBundle.verifiedAccount);
    expect(el.querySelector("h4")?.textContent).toBe("Verified account");
    expect(q(el, "verdict")).toContain("matches the assumed onset");
    expect(q(el, "certainty")).toBe("reference");
    expect(q(el, "verified")).toBe("Verified onset 10:33 UTC (12:33 Europe/Madrid)");
    expect(q(el, "grade")).toBe("Source grade: official");
    expect(el.querySelector('[data-verbatim="quote"]')?.textContent).toBe(
      iberiaTestBundle.verifiedAccount.quote,
    );
    expect(el.querySelector("a")?.getAttribute("href")).toBe(
      iberiaTestBundle.verifiedAccount.sourceUrl,
    );
    expect(findForbiddenWords(el)).toEqual([]);
    expect(q(el, "quote")).toMatch(/^Quoted from the source: /);
  });

  it("shows a differing account with both onsets", () => {
    const el = show(ACCOUNT_DIFFERS);
    expect(q(el, "verdict")).toContain("differs from the assumed onset");
    expect(q(el, "assumed")).toContain("10:33 UTC");
    expect(q(el, "verified")).toContain("10:41 UTC");
    expect(q(el, "grade")).toBe("Source grade: press");
  });

  it("handles an account with no precise source", () => {
    const el = show({
      verdict: "no-precise-source",
      sourceGrade: null,
      sourceUrl: null,
      quote: null,
      localTime: null,
      verifiedOnsetUtc: null,
      assumedOnsetUtc: "2025-04-28T10:33:00Z",
    });
    expect(q(el, "verdict")).toContain("No precise source on record");
    expect(q(el, "verified")).toBeUndefined();
    expect(el.querySelector("a")).toBeNull();
    expect(el.querySelector("q")).toBeNull();
  });
});

describe("RightPanel: two blocks and credit lines", () => {
  let ctx: ReturnType<typeof useBundle>;
  const Probe = (): null => ((ctx = useBundle()), null);
  it("keeps Engine reading and Verified account in separate sections, and lists credits as given", () => {
    render(
      <FigureModeProvider mode="development">
        <BundleProvider bundle={iberiaTestBundleDiffers}>
          <Probe />
          <RightPanel />
        </BundleProvider>
      </FigureModeProvider>,
    );
    act(() => {
      ctx.setSelectedBin(iberiaTestBundle.bins[9] as number);
      ctx.setSelectedZone("ES");
    });
    const engine = document.querySelector('[data-panel="engine-reading"]') as HTMLElement;
    const account = document.querySelector('[data-panel="verified-account"]') as HTMLElement;
    expect(engine.querySelector("h4")?.textContent).toBe("Engine reading");
    expect(engine.contains(account)).toBe(false);
    expect(account.contains(engine)).toBe(false);
    expect(engine.querySelector('[data-verbatim="quote"]')).toBeNull();
    expect(account.textContent).not.toContain("Probability");
    const credits = Array.from(document.querySelectorAll('[data-panel="credit-lines"] li')).map(
      (e) => e.textContent,
    );
    expect(credits).toEqual([...iberiaTestBundle.creditLines]);
    expect(document.querySelector('[data-panel="root"] img')).toBeNull();
  });
});
