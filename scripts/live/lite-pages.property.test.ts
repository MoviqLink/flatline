import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { esc, iso } from "./lite-html.ts";
import { litePages } from "./lite-pages.ts";
import { stateArb } from "./state-arb.ts";

const LIMIT = 15_000;
const STALE = "If this time is more than 45 minutes old, the reading is stale.";
const WORDS = {
  none: "Normal",
  watch: "Watch",
  confirmed: "Confirmed",
  no_reading: "No reading",
} as const;

/** What a parser would find: tags of the page, and the attribute values that could fetch something. */
const tags = (html: string): string[] =>
  [...html.matchAll(/<\/?([a-z0-9]+)/gi)].map((m) => (m[1] as string).toLowerCase());
const hrefs = (html: string): string[] =>
  [...html.matchAll(/\shref="([^"]*)"/g)].map((m) => m[1] as string);

// Feature: live-reading, Property 10: lite pages are bounded, script-free and complete
// **Validates: Requirements 6.1, 6.3, 6.4, 6.8**
describe("lite pages: bounds", () => {
  it("every page is under 15,000 bytes, has no script, requests nothing, and the index names every zone", () => {
    fc.assert(
      fc.property(stateArb, fc.boolean(), (s, refresh) => {
        const pages = litePages(s, refresh);
        const codes = Object.keys(s.zones);
        expect(Object.keys(pages).sort()).toEqual(
          ["index.html", ...codes.map((c) => `${c}.html`)].sort(),
        );
        for (const html of Object.values(pages)) {
          expect(Buffer.byteLength(html, "utf8")).toBeLessThan(LIMIT);
          expect(html.toLowerCase()).not.toContain("<script");
          expect(html).not.toMatch(/https?:\/\//i);
          expect(html).not.toMatch(/url\(|@import|\ssrc=/i);
          const names = new Set(tags(html));
          for (const bad of [
            "script",
            "img",
            "link",
            "iframe",
            "object",
            "embed",
            "video",
            "audio",
          ])
            expect(names.has(bad)).toBe(false);
          for (const h of hrefs(html))
            expect(h).toMatch(/^(?:\/|\/lite\/es\/(?:[A-Z]{2}\.html)?|[A-Za-z0-9_-]+\.html)$/);
        }
        const index = pages["index.html"] as string;
        for (const c of codes) {
          expect(index).toContain(`href="${c}.html"`);
          expect(hrefs(pages[`${c}.html`] as string)).toContain("index.html");
        }
        // Zones above normal come first.
        const rows = [...index.matchAll(/<li class="(none|watch|confirmed|no_reading)">/g)].map(
          (m) => m[1],
        );
        const firstNormal = rows.findIndex((r) => r === "none" || r === "no_reading");
        if (firstNormal >= 0)
          expect(rows.slice(firstNormal).some((r) => r === "watch" || r === "confirmed")).toBe(
            false,
          );
        expect(/http-equiv="refresh"/.test(index)).toBe(refresh);
      }),
      { numRuns: 150 },
    );
  });
});

// Feature: live-reading, Property 11: lite page fields are present and correctly worded
// **Validates: Requirements 6.2, 6.5, 6.7**
describe("lite pages: fields", () => {
  it("shows the level in words, the figures, the time in UTC, the stale sentence and the line", () => {
    fc.assert(
      fc.property(stateArb, (s) => {
        const pages = litePages(s, false);
        for (const [code, z] of Object.entries(s.zones)) {
          const html = pages[`${code}.html`] as string;
          expect(html).toContain(`<strong>${WORDS[z.level]}.</strong>`);
          expect(html).toContain(`class="${z.level}"`);
          expect(html).toContain(`${iso(z.bin)} UTC`);
          expect(html).toContain(STALE);
          expect(html).toContain(esc(z.line ?? "no line"));
          if (z.probability !== null) expect(html).toContain(z.probability.value.toFixed(3));
          if (z.darkShare !== null) expect(html).toContain(z.darkShare.value.toFixed(3));
          if (z.since !== null) expect(html).toContain(esc(iso(z.since)));
          const lower = html.toLowerCase();
          const electrical = z.level === "confirmed" && z.kind?.value === "electrical";
          if (!electrical) expect(lower).not.toContain("power outage confirmed");
          expect(lower).not.toContain("blackout");
          if (z.level === "no_reading") expect(html).toContain("not a normal reading");
          expect(html).not.toMatch(/will (return|be restored)/i);
        }
        expect(pages["index.html"]).toContain(STALE);
      }),
      { numRuns: 100 },
    );
  });

  it("uses the colours of the brief and always the word beside them", () => {
    const css = (litePages as unknown as (s: unknown, r: boolean) => Record<string, string>)(
      {
        reading: { window: { end: 600, binSeconds: 300 }, generatedAt: "x" },
        zones: {},
        sources: {},
      },
      false,
    )["index.html"] as string;
    for (const c of ["#070A10", "#ECF0F4", "#FFB05C", "#FF5C3C"]) expect(css).toContain(c);
  });
});
