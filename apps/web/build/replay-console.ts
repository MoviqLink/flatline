import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { validateCatalogIndex, validateReplayBundle } from "@flatline/catalog-types";
import type { CountryCollection, CountryFeature } from "../src/map/countries.ts";
import type { ReplayPower } from "../src/theatre/power-data.ts";
import { consoleData, replayPositions, scriptJson } from "./replay-console-data.ts";
import { consoleMap } from "./replay-console-map.ts";

const reader = (filename: string): unknown => JSON.parse(readFileSync(filename, "utf8")) as unknown;
const safeId = /^[a-z0-9][a-z0-9-]*$/;

function embeddedStyles(siteDir: string): string {
  const html = readFileSync(join(siteDir, "repeticion-iberica.html"), "utf8");
  const css = /<style>([\s\S]+?)<\/style>/.exec(html)?.[1];
  if (!css) throw new Error("Missing styles in the approved Iberia replay console.");
  // Keep the copyright, website references and OFL text as plain prose in the font notice.
  return css.replace(/\/\*\s*Copyright 2017 The Barlow Project Authors[\s\S]*?\*\//, (notice) =>
    notice
      .replaceAll("https://github.com/jpt/barlow", "github.com/jpt/barlow")
      .replace("http://scripts.sil.org/OFL", "scripts.sil.org/OFL"),
  );
}

function renderedContent(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(
    /\/\*@@([A-Z]+)@@\*\/|@@([A-Z]+)@@/g,
    (match: string, comment: string | undefined, unwrapped: string | undefined) =>
      values[comment ?? unwrapped ?? ""] ?? match,
  );
}

/** Builds standalone views from precisely the same catalog and power assets served to the theatre. */
export function writeReplayConsoles(siteDir: string): readonly string[] {
  const output = join(siteDir, "repeticiones");
  mkdirSync(output, { recursive: true });
  const catalogPath = join(siteDir, "catalog", "index.json");
  const events: string[] = [];
  if (existsSync(catalogPath)) {
    const index = validateCatalogIndex(reader(catalogPath));
    if (!index.ok) throw new Error("Could not read the replay catalog for the control panels.");
    const template = readFileSync(
      new URL("./replay-console.template.html", import.meta.url),
      "utf8",
    );
    const runtime = readFileSync(new URL("./replay-console-runtime.mjs", import.meta.url), "utf8");
    const world = reader(join(siteDir, "countries.geo.json")) as CountryCollection;
    const selectTheme = readFileSync(new URL("../src/styles/select.css", import.meta.url), "utf8");
    const css = embeddedStyles(siteDir) + "\n" + selectTheme;
    for (const entry of index.value.events) {
      if (
        entry.kind === "live" ||
        !safeId.test(entry.id) ||
        !/^[a-z0-9-]+\.json$/.test(entry.bundlePath)
      )
        continue;
      const bundleFile = join(siteDir, "catalog", entry.bundlePath);
      if (!existsSync(bundleFile)) continue;
      const checked = validateReplayBundle(reader(bundleFile));
      if (!checked.ok || checked.value.id !== entry.id) continue;
      const bundle = checked.value;
      const powerFile = join(siteDir, "replay-power", entry.id + ".json");
      const power = existsSync(powerFile)
        ? (reader(powerFile) as { zones: ReplayPower }).zones
        : {};
      const iberia = entry.id === "iberia";
      const territories = iberia
        ? ["ES", "PT"].flatMap((code) => {
            const file = join(siteDir, "regions", code + ".geojson");
            if (!existsSync(file)) return [];
            return (reader(file) as { features: CountryFeature[] }).features;
          })
        : [];
      const map = consoleMap(world, bundle.zones, replayPositions(bundle), iberia, territories);
      const html = renderedContent(template, {
        CSS: css,
        LAND: map.land,
        BOUNDARIES: map.boundaries,
        DISTRICTS: map.districtPaths,
        LABELS: map.labels,
        CITIES: map.cities,
        GRID: map.grid,
        DATA: scriptJson(consoleData(bundle, power, map.project, "/catalog/" + entry.bundlePath)),
        RUNTIME: runtime,
      });
      writeFileSync(join(output, entry.id + ".html"), html);
      events.push(entry.id);
    }
  }
  writeFileSync(join(output, "index.json"), JSON.stringify({ events }) + "\n");
  return events;
}
