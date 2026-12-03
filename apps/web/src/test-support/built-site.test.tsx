// @vitest-environment jsdom
// The built site, read from apps/web/dist/site (after `npm run build:catalog` and the web build):
// the replay page lists every bundle of catalog/index.json and the theatre loads each one. The map
// is replaced by a stub, because MapLibre needs WebGL, which jsdom does not have.
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CatalogIndex } from "@flatline/catalog-types";
import { App } from "../App.js";
import { BUNDLE_INVALID } from "../copy/copy.js";
import type { FetchLike } from "../data/loaders.js";

vi.mock("../map/Map.js", () => ({
  default: function FakeMap() {
    return <div data-testid="fake-map" />;
  },
}));

// jsdom gives import.meta.url an http address, so the site folder is found from the working
// directory: the repository root (npm test) or apps/web (the workspace test script).
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const root = new URL(`file://${encodeURI(cwd)}/`);
const site =
  [new URL("apps/web/dist/site/", root), new URL("dist/site/", root)].find((u) =>
    existsSync(new URL("catalog/index.json", u)),
  ) ?? new URL("dist/site/", root);
const built = existsSync(new URL("catalog/index.json", site));
const read = (path: string): string => readFileSync(new URL(path.replace(/^\//, ""), site), "utf8");

const siteFetch: FetchLike = (url) => {
  const path = url.split("?")[0] ?? url;
  const file = new URL(path.replace(/^\//, ""), site);
  if (!existsSync(file)) return Promise.resolve(new Response("", { status: 404 }));
  return Promise.resolve(
    new Response(read(path), { status: 200, headers: { "content-type": "application/json" } }),
  );
};

afterEach(cleanup);

function mount(path: string): ReturnType<typeof render> {
  window.history.replaceState(null, "", path);
  return render(<App fetchImpl={siteFetch} />);
}

if (!built)
  console.log(
    "Skipped: no apps/web/dist/site/catalog/index.json. Run build:catalog, then the web build.",
  );

describe.skipIf(!built)("the built site", () => {
  const index = built ? (JSON.parse(read("catalog/index.json")) as CatalogIndex) : null;

  it("lists every bundle of the catalogue on the replay page", async () => {
    mount("/history");
    const more = await screen.findAllByRole("button", { name: /^Show all/ }).catch(() => []);
    more[0]?.click();
    for (const e of index?.events ?? [])
      expect(await screen.findByText(e.name)).toBeInTheDocument();
    console.log(`replay page lists: ${(index?.events ?? []).map((e) => e.id).join(", ")}`);
  });

  it.each((index?.events ?? []).map((e) => [e.id, e] as const))(
    "plays the theatre of %s",
    async (_id, e) => {
      const { container } = mount(`/history/${e.id}`);
      await screen.findByTestId("fake-map", {}, { timeout: 10_000 });
      expect(container.textContent).not.toContain(BUNDLE_INVALID);
      expect(screen.getByRole("navigation", { name: "Zones" })).toBeInTheDocument();
      const missing = container.querySelector(".theatre-missing")?.textContent ?? "";
      if (e.missingWitnesses.length > 0)
        expect(missing).toBe(`Not in this replay: ${e.missingWitnesses.join(", ")}`);
      else expect(missing).toBe("");
      await waitFor(() => expect(container.querySelector(".timebar")).not.toBeNull());
      const bins = (JSON.parse(read(`catalog/${e.bundlePath}`)) as { bins: number[] }).bins.length;
      console.log(
        `theatre ${e.id}: ${String(bins)} bins, zones ${e.zones.join(" ")}, missing: ${missing || "none"}`,
      );
    },
    30_000,
  );
});
