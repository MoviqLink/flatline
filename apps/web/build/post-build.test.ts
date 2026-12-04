// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkDist, foreignUrls } from "./check-dist.ts";
import { copyInputs, MISSING_CATALOGUE, MISSING_SCOREBOARD } from "./copy-inputs.ts";
import {
  buildMethod,
  buildSources,
  creditMismatches,
  writeGeneratedText,
} from "./generated-text.ts";
import { budgetFailures, firstLoadFiles, measure } from "./sizes.ts";
import { writeFallback } from "./spa-fallback.ts";
import { parseTermsTable } from "./sources-parse.ts";

const TABLE = [
  "| Source | Terms | What binds us | Credit line shown in the app | Recorded |",
  "| --- | --- | --- | --- | --- |",
  "| RIPE Atlas | Terms v3.5 | Public data. | Data: RIPE Atlas (RIPE NCC) | Yes |",
].join("\n");
const REGISTRY = [{ id: "ripe-atlas", creditLine: "Data: RIPE Atlas (RIPE NCC)" }];

let root: string;
let site: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "flatline-post-"));
  site = join(root, "apps/web/dist/site");
  mkdirSync(site, { recursive: true });
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs/SOURCES.md"), `# Sources\n\n${TABLE}\n`);
  writeFileSync(join(site, "index.html"), "<!doctype html><p>index</p>");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("post-build helpers", () => {
  it("writes 404.html equal to index.html", () => {
    writeFallback(site);
    expect(readFileSync(join(site, "404.html"), "utf8")).toBe(
      readFileSync(join(site, "index.html"), "utf8"),
    );
  });

  it("succeeds and names each missing input when catalog/ and the scoreboard are absent", () => {
    expect(copyInputs(root, site)).toEqual([MISSING_CATALOGUE, MISSING_SCOREBOARD]);
  });

  it("names the missing catalogue index when catalog/ is empty, and copies the files that exist", () => {
    mkdirSync(join(root, "catalog"));
    mkdirSync(join(root, "validation"));
    writeFileSync(join(root, "validation/scoreboard.json"), "{}");
    const notes = copyInputs(root, site);
    expect(notes[0]).toBe(MISSING_CATALOGUE);
    expect(readFileSync(join(site, "validation/scoreboard.json"), "utf8")).toBe("{}");
  });

  it("generated files carry their header, in the shape the pages read", () => {
    writeGeneratedText(root, site, REGISTRY);
    const sources = JSON.parse(readFileSync(join(site, "sources.json"), "utf8"));
    expect(sources.generatedBy).toBe("apps/web/build/post-build.ts");
    expect(sources.inputs).toContain("docs/SOURCES.md");
    expect(sources.witnesses).toEqual([
      {
        id: "ripe-atlas",
        name: "RIPE Atlas",
        terms: "Terms v3.5. Public data.",
        ownerUrl: "https://atlas.ripe.net",
      },
    ]);
    const method = JSON.parse(readFileSync(join(site, "method.json"), "utf8"));
    expect(method.generatedBy).toBe("apps/web/build/post-build.ts");
    expect(
      JSON.parse(readFileSync(join(site, "credit-lines.json"), "utf8")).generatedBy,
    ).toBeTruthy();
  });

  it("generates distinct terms and documents the primary RIPEstat link", () => {
    const docs = existsSync("docs/SOURCES.md") ? "docs/SOURCES.md" : "../../docs/SOURCES.md";
    const rows = parseTermsTable(readFileSync(docs, "utf8"));
    const { witnesses } = buildSources(
      [
        { id: "ioda", creditLine: "" },
        { id: "ripestat", creditLine: "" },
      ],
      rows,
    );
    expect(witnesses[0]?.terms).toContain("did not establish a licence");
    expect(witnesses[1]?.terms).toContain("notifying the RIPE NCC of research results");
    expect(readFileSync(docs, "utf8")).toContain(
      "https://www.ripe.net/about-us/legal/ripestat-service-terms-and-conditions/#article-3-use-of-the-ripestat-service",
    );
  });

  it("method.json falls back when docs/METHOD.md is absent, and reads two paragraphs when present", () => {
    writeGeneratedText(root, site, REGISTRY);
    expect(JSON.parse(readFileSync(join(site, "method.json"), "utf8")).available).toBe(false);
    const built = buildMethod("# Title\n\nFirst para\nwraps.\n\nSecond para.\n\nThird.");
    expect("paragraphs" in built ? built.paragraphs : null).toEqual([
      "First para wraps.",
      "Second para.",
    ]);
    expect(buildMethod("# Only a title").available).toBe(false);
  });

  it("fails on a credit-line mismatch", () => {
    const rows = parseTermsTable(TABLE);
    expect(creditMismatches(REGISTRY, rows)).toEqual([]);
    expect(creditMismatches([{ id: "ripe-atlas", creditLine: "Data: other" }], rows)).toHaveLength(
      1,
    );
    expect(() =>
      writeGeneratedText(root, site, [{ id: "ripe-atlas", creditLine: "Data: other" }]),
    ).toThrow(/Credit line/);
    expect(buildSources(REGISTRY, rows).witnesses).toHaveLength(1);
  });
});

describe("sizes and output checks", () => {
  const put = (rel: string, data: Uint8Array | string) => {
    mkdirSync(join(site, rel, ".."), { recursive: true });
    writeFileSync(join(site, rel), data);
  };

  it("first load excludes the map chunk by name", () => {
    const files = [
      "index.html",
      "assets/index-a.js",
      "assets/vendor-react-b.js",
      "assets/vendor-maplibre-c.js",
      "assets/Map-d.js",
      "assets/index-e.css",
      "countries.geo.json",
      "assets/ibm-plex-sans-latin-400-normal-x.woff2",
      "assets/ibm-plex-sans-latin-600-normal-x.woff2",
    ];
    expect(firstLoadFiles(files)).toEqual([
      "index.html",
      "assets/index-a.js",
      "assets/vendor-react-b.js",
      "assets/index-e.css",
      "assets/ibm-plex-sans-latin-400-normal-x.woff2",
    ]);
  });

  it("a 601 KB compressed bundle fails and a 599 KB bundle passes", () => {
    // Random bytes do not compress, so gzip size is near the raw size plus a few bytes.
    put("catalog/big.json", randomBytes(601 * 1024));
    put("catalog/ok.json", randomBytes(599 * 1024));
    const w = measure(site);
    const fails = budgetFailures(w, 450, 600);
    expect(fails).toHaveLength(1);
    expect(fails[0]).toContain("catalog/big.json");
  });

  it("fails first load above 450 KB", () => {
    put("assets/index-a.js", randomBytes(451 * 1024));
    expect(budgetFailures(measure(site), 450, 600)[0]).toContain("First load");
  });

  it("fails on a test-folder file and a foreign URL, passes a clean site", () => {
    expect(checkDist(site)).toEqual([]);
    put("assets/x.test.js", "x");
    put("test-support/a.js", "x");
    put("assets/app.js", 'fetch("https://example.org/a")');
    expect(checkDist(site)).toHaveLength(3);
    expect(foreignUrls('<a href="https://a.b/c">', true)).toHaveLength(1);
    expect(foreignUrls('a="http://www.w3.org/2000/svg"')).toEqual([]);
  });

  it("fails when countries.geo.json exceeds 400 KB", () => {
    put("countries.geo.json", "x".repeat(401 * 1024));
    expect(checkDist(site)).toEqual(["countries.geo.json exceeds 400 KB."]);
  });
});
