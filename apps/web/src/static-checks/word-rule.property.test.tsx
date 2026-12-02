// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReplayBundle } from "@flatline/catalog-types";
import { validateReplayBundle } from "@flatline/catalog-types";
import * as fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App.js";
import { findForbiddenWords, KindLabel, Quote } from "../copy/word-rule.js";
import { useBundle } from "../data/BundleContext.js";
import type { FetchLike } from "../data/loaders.js";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { fakeFetch } from "../test-support/theatre-harness.js";
import { testCatalog } from "../test-support/test-catalog.js";

// The fake map exposes the bin and zone setters, so a run can pick any bin and any zone.
vi.mock("../map/Map.js", () => ({
  default: function FakeMap() {
    const { bundle, setSelectedBin, setSelectedZone } = useBundle();
    return (
      <div data-testid="fake-map">
        {bundle.bins.map((b) => (
          <button key={b} type="button" data-bin={b} onClick={() => setSelectedBin(b)} />
        ))}
        {bundle.zones.map((z) => (
          <button key={z} type="button" data-pick={z} onClick={() => setSelectedZone(z)} />
        ))}
      </div>
    );
  },
}));
afterEach(cleanup);
const WORDS = ["blackout", "Power outage", "BLACKOUT", "power outage"];
const clean = fc
  .stringMatching(/^[A-Za-z0-9 ,.]{1,24}$/)
  .filter((s) => !/blackout|power outage/i.test(s));
const text = fc.oneof(
  clean,
  fc.tuple(clean, fc.constantFrom(...WORDS), clean).map((t) => t.join(" ")),
);
const zoneSpec = fc.record({
  level: fc.constantFrom("none", "watch", "confirmed"),
  kind: fc.constantFrom("electrical", "internet", "undetermined"),
  label: text,
});
function bundleFrom(
  specs: readonly (typeof zoneSpec extends fc.Arbitrary<infer T> ? T : never)[],
  quote: string,
  name: string,
): ReplayBundle {
  const edit = (all: ReplayBundle["results"]): ReplayBundle["results"] =>
    Object.fromEntries(
      Object.entries(all).map(([zone, bins]) => {
        const spec = specs[iberiaTestBundle.zones.indexOf(zone) % specs.length];
        return [
          zone,
          Object.fromEntries(
            Object.entries(bins).map(([bin, r]) => [
              bin,
              spec === undefined || spec.level === "none"
                ? { ...r, level: "none", kind: null, kindLabel: null }
                : { ...r, level: spec.level, kind: spec.kind, kindLabel: spec.label },
            ]),
          ),
        ];
      }),
    ) as ReplayBundle["results"];
  return {
    ...iberiaTestBundle,
    name,
    results: edit(iberiaTestBundle.results),
    hindsight: edit(iberiaTestBundle.hindsight),
    verifiedAccount: { ...iberiaTestBundle.verifiedAccount, quote },
  };
}

function wrapped(bundle: ReplayBundle, entryName: string): FetchLike {
  const base = fakeFetch({ bundles: { "/catalog/iberia-test.json": bundle } });
  return (url: string) =>
    url === "/catalog/index.json"
      ? Promise.resolve(
          new Response(
            JSON.stringify({
              ...testCatalog,
              events: testCatalog.events.map((e) => ({ ...e, name: entryName })),
            }),
          ),
        )
      : base(url);
}

const settle = (): Promise<void> =>
  act(async () => void (await new Promise((r) => setTimeout(r, 5))));

describe("word rule over every page", () => {
  /**
   * **Property 8: "Power outage" and "blackout" never appear outside an electrical Kind_Label or a quoted Verified_Account**
   * **Validates: Requirements 13.3, 14.10, 24.6**
   */
  it("keeps the words inside the verbatim markers on every page, bin and zone", async () => {
    await fc.assert(
      fc
        .asyncProperty(
          fc.array(zoneSpec, { minLength: 1, maxLength: 6 }),
          text,
          clean,
          clean,
          fc.integer({ min: 0, max: 11 }),
          fc.integer({ min: 0, max: 5 }),
          fc.constantFrom(
            "/",
            "/replay",
            "/replay/iberia-test",
            "/replay/iberia-test?cinema=1",
            "/replay/iberia-test-simulation",
            "/scoreboard",
            "/sources",
            "/nope",
            "/replay/nope",
          ),
          async (specs, quote, name, entryName, binIx, zoneIx, path) => {
            cleanup();
            window.history.replaceState(null, "", path);
            const { container } = render(
              <App fetchImpl={wrapped(bundleFrom(specs, quote, name), entryName)} />,
            );
            await settle();
            if (
              screen.queryByTestId("fake-map") !== null &&
              path.startsWith("/replay/iberia-test")
            ) {
              const user = userEvent.setup();
              const bin = iberiaTestBundle.bins[binIx % iberiaTestBundle.bins.length] as number;
              const zone = iberiaTestBundle.zones[zoneIx % iberiaTestBundle.zones.length] as string;
              await user.click(container.querySelector(`[data-bin="${bin}"]`) as HTMLElement);
              await user.click(container.querySelector(`[data-pick="${zone}"]`) as HTMLElement);
              await settle();
            }
            expect(findForbiddenWords(container)).toEqual([]);
          },
        )
        .afterEach(cleanup),
      { numRuns: 30 },
    );
  }, 120_000);

  it("accepts the words inside a generated KindLabel and Quote, and flags them outside", () => {
    fc.assert(
      fc.property(text, (t) => {
        const { container } = render(
          <div>
            <KindLabel text={t} />
            <Quote text={t} />
          </div>,
        );
        const plain = findForbiddenWords(t);
        const inside = findForbiddenWords(container);
        cleanup();
        expect(inside).toEqual([]);
        expect(plain.length > 0).toBe(/blackout|power outage/i.test(t));
      }),
    );
  });

  it("rejects the words as an event name in validateReplayBundle", () => {
    fc.assert(
      fc.property(clean, fc.constantFrom(...WORDS), clean, (a, w, b) => {
        const r = validateReplayBundle({ ...iberiaTestBundle, name: `${a} ${w} ${b}` });
        expect(r.ok).toBe(false);
      }),
    );
    expect(validateReplayBundle(iberiaTestBundle).ok).toBe(true);
  });
});
