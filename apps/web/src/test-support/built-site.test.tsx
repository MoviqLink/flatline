// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readScoreboardFile, type CatalogIndex, type ReplayBundle } from "@flatline/catalog-types";
import { App } from "../App.js";
import { BUNDLE_INVALID } from "../copy/copy.js";
import { sourceName } from "../copy/families.js";
import type { FetchLike } from "../data/loaders.js";
import { isEventRow } from "../scoreboard/EventRows.js";

// The technical replay needs WebGL; the standalone replay uses SVG and runs in jsdom.
vi.mock("../map/Map.js", () => ({
  default: function FakeMap() {
    return <div data-testid="fake-map" />;
  },
}));

// jsdom does not expose a file URL for this module. Find the built site from either test cwd.
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const root = new URL(`file://${encodeURI(cwd)}/`);
const site = [new URL("apps/web/dist/site/", root), new URL("dist/site/", root)].find((path) =>
  existsSync(new URL("catalog/index.json", path)),
);
const siteFile = (path: string): URL => new URL(path.replace(/^\//, ""), site ?? root);
const read = (path: string): string => readFileSync(siteFile(path), "utf8");
const events = site ? (JSON.parse(read("catalog/index.json")) as CatalogIndex).events : [];

const siteFetch: FetchLike = (url) => {
  const path = url.split("?")[0] ?? url;
  if (!existsSync(siteFile(path))) return Promise.resolve(new Response("", { status: 404 }));
  return Promise.resolve(
    new Response(read(path), { status: 200, headers: { "content-type": "application/json" } }),
  );
};

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function mount(path: string): ReturnType<typeof render> {
  window.history.replaceState(null, "", path);
  return render(<App fetchImpl={siteFetch} />);
}

function runReplay(document: Document, location: URL, fetch: FetchLike): void {
  const script = document.querySelector('script[type="module"]')?.textContent;
  if (!script) throw new Error("Missing runtime in the standalone replay HTML.");
  // jsdom does not execute modules. Run the exact inline program against the parsed document.
  runInNewContext(script, {
    document,
    location,
    window,
    fetch,
    URL: window.URL,
    Option: window.Option,
    setInterval,
    clearInterval,
    ResizeObserver: class {
      observe() {}
    },
  });
}

if (!site) console.log("Skipped: build the replay catalogue and the web workspace first.");

describe.skipIf(!site)("the built replay catalogue", () => {
  it("lists all confirmed recordings in catalogue order across pages", async () => {
    const scoreboard = readScoreboardFile(JSON.parse(read("validation/scoreboard.json")));
    if (!scoreboard.ok) throw new Error(`Invalid built scoreboard at ${scoreboard.path}.`);
    const confirmed = scoreboard.value.detection.rows
      .filter(isEventRow)
      .filter(({ zones }) => zones.some(({ highestLevel }) => highestLevel === "confirmed"));
    const expected = events
      .filter(({ id, kind }) => kind === "recorded" && confirmed.some(({ event }) => event === id))
      .map(({ id }) => `/history/${id}`);
    mount("/history");
    const list = await screen.findByRole("list", { name: "Replays" });
    const listed: (string | null)[] = [];
    for (let offset = 0; offset < expected.length; offset += 6) {
      const links = within(list)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"));
      expect(links).toEqual(expected.slice(offset, offset + 6));
      listed.push(...links);
      if (offset + 6 < expected.length) {
        fireEvent.click(screen.getByRole("link", { name: "Next page" }));
      }
    }
    expect(listed).toEqual(expected);
  });
});

describe.skipIf(!site)("the built standalone replay", () => {
  for (const entry of events.filter(({ kind }) => kind !== "live")) {
    it(`opens and scrubs the generated HTML for ${entry.id}`, async () => {
      mount(`/history/${entry.id}`);
      const frame = await screen.findByTitle(entry.name, {}, { timeout: 10_000 });
      const src = frame.getAttribute("src");
      expect(src).toBe(`/repeticiones/${entry.id}.html?embed=1&lang=en`);
      expect(
        screen.getByRole("link", { name: "Technical replay and event record" }),
      ).toHaveAttribute("href", `/history/${entry.id}?vista=tecnica`);
      expect(screen.getByRole("link", { name: "Open the standalone replay" })).toHaveAttribute(
        "href",
        entry.id === "iberia" ? "/repeticion-iberica.html" : `/repeticiones/${entry.id}.html`,
      );

      const location = new URL(src!, window.location.origin);
      const html = read(location.pathname);
      const replay = new DOMParser().parseFromString(html, "text/html");
      const data = JSON.parse(replay.querySelector("#archive-data")?.textContent ?? "null");
      const bundle = JSON.parse(read(`catalog/${entry.bundlePath}`)) as ReplayBundle;
      const simulated = entry.kind === "simulation";
      const href = bundle.verifiedAccount.sourceUrl;
      const canonical = href ? new URL(href) : null;
      const sourceUrl = !simulated && canonical?.protocol === "https:" ? canonical.href : null;
      const attributionPath = sourceUrl === null ? null : `/catalog/${entry.bundlePath}`;
      expect(data).toMatchObject({
        id: entry.id,
        bins: bundle.bins,
        zones: bundle.zones,
        simulated,
        attributionPath,
      });
      expect(data).not.toHaveProperty("sourceUrl");
      const notice = replay.querySelector("style")?.textContent?.split("*/", 1)[0];
      expect(notice?.includes("The Barlow Project Authors (github.com/jpt/barlow)")).toBe(true);
      expect(notice?.includes("scripts.sil.org/OFL")).toBe(true);
      expect(notice?.includes("SIL OPEN FONT LICENSE Version 1.1")).toBe(true);

      const request = vi.fn(siteFetch);
      runReplay(replay, location, request);
      const source = replay.querySelector<HTMLAnchorElement>("#onset-source")!;
      if (sourceUrl === null) {
        expect(source.hidden).toBe(true);
        expect(request).not.toHaveBeenCalled();
      } else {
        expect(request).toHaveBeenCalledExactlyOnceWith(attributionPath, {
          mode: "same-origin",
          redirect: "error",
          credentials: "omit",
        });
        await waitFor(() => expect(source.getAttribute("href")).toBe(sourceUrl));
        expect(source.hidden).toBe(false);
      }
      expect(replay.documentElement.lang).toBe("en");
      expect(replay.querySelector("h1")?.textContent).toBeTruthy();
      expect(replay.querySelector("svg#map")).not.toBeNull();
      expect(replay.querySelector<HTMLParagraphElement>("#scenario-warning")?.hidden).toBe(
        !simulated,
      );

      const scrub = replay.querySelector<HTMLInputElement>("#scrub")!;
      const clock = (bin: number) => new Date(bin * 1000).toISOString().slice(11, 16) + " UTC";
      expect(scrub.max).toBe(String(bundle.bins.length - 1));
      scrub.value = "0";
      scrub.dispatchEvent(new Event("input"));
      expect(replay.querySelector("#clock")?.textContent).toBe(clock(bundle.bins[0]!));
      if (bundle.bins.length > 1) {
        replay.querySelector<HTMLButtonElement>("#next")!.click();
        expect(scrub.value).toBe("1");
        expect(replay.querySelector("#clock")?.textContent).toBe(clock(bundle.bins[1]!));
      }
    });
  }

  it("plays directly from disk without requesting the catalogue", () => {
    const entry = events.find(({ kind }) => kind === "recorded");
    if (!entry) throw new Error("Missing recorded replay in the built catalogue.");
    const path = `/repeticiones/${entry.id}.html`;
    const replay = new DOMParser().parseFromString(read(path), "text/html");
    const request = vi.fn(siteFetch);
    runReplay(replay, new URL(`file://${path}`), request);
    expect(request).not.toHaveBeenCalled();
    expect(replay.querySelector<HTMLAnchorElement>("#onset-source")?.hidden).toBe(true);
    const next = replay.querySelector<HTMLButtonElement>("#next")!;
    const scrub = replay.querySelector<HTMLInputElement>("#scrub")!;
    const previous = Number(scrub.value);
    next.click();
    expect(scrub.value).toBe(String(previous + 1));
  });
});

describe.skipIf(!site)("the built technical replay", () => {
  for (const entry of events) {
    it(`loads the technical theatre for ${entry.id}`, async () => {
      const { container } = mount(`/history/${entry.id}?vista=tecnica`);
      await screen.findByTestId("fake-map", {}, { timeout: 10_000 });
      expect(container.textContent).not.toContain(BUNDLE_INVALID);
      expect(screen.getByRole("navigation", { name: "Zones" })).toBeInTheDocument();
      const missing = container.querySelector(".theatre-missing")?.textContent ?? "";
      expect(missing).toBe(
        entry.missingWitnesses.length > 0
          ? `Not in this replay: ${entry.missingWitnesses.map(sourceName).join(", ")}`
          : "",
      );
      await waitFor(() => expect(container.querySelector(".timebar")).not.toBeNull());
    }, 30_000);
  }
});
