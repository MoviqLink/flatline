// The scan rules of task 26.1. Each takes files and returns findings; an empty list means the rule holds.
import {
  findAll,
  isCode,
  isCss,
  isTestFile,
  stripComments,
  type Finding,
  type SourceFile,
} from "./scan";

const noComments = (f: SourceFile): string => stripComments(f.text, !isCss(f.path));
const inCode = (f: SourceFile): boolean => !isTestFile(f.path);

/** Requirement 21.6. Test files may say "infinite" about numbers; no non-test file may say it at all. */
export function motionFindings(files: readonly SourceFile[]): Finding[] {
  return files.flatMap((f) => [
    ...(inCode(f) ? findAll(f, /\binfinite\b/i) : []),
    ...findAll(f, /\bsetInterval\s*\(/, noComments(f)),
  ]);
}

export interface UrlAllow {
  readonly path: RegExp;
  readonly url: RegExp;
  readonly reason: string;
}

/** Every URL that may appear, and why. Anything else is a request or a link to a foreign origin. */
export const URL_ALLOW_LIST: readonly UrlAllow[] = [
  {
    path: /./,
    url: /^http:\/\/www\.w3\.org\/2000\/svg$/,
    reason: "SVG xmlns namespace identifier, never requested",
  },
  {
    path: /^src\/test-support\/iberia-test-bundle\.ts$/,
    url: /^https:\/\/(?:www\.ree\.es|sensor\.community|wspr\.live|www\.entsoe\.eu\/publications\/blackout\/28-april-2025-iberian-blackout\/|example\.invalid\/test-data)$/,
    reason:
      "owner links of the witnesses and the Verified_Account source of the test bundle, rendered as plain <a href> text links",
  },
  {
    path: /^src\/data\/loaders\.test\.ts$/,
    url: /^(?:https:)?\/\/evil\.example\/x\.json$/,
    reason: "inputs the loader must refuse; they are never requested",
  },
  {
    path: /^dist\/site\/assets\/vendor-(?:react|maplibre)-[\w-]+\.js$/,
    url: /^http:\/\/www\.w3\.org\/(?:1999\/(?:xhtml|xlink)|1998\/Math\/MathML|XML\/1998\/namespace)$/,
    reason: "XML namespace identifiers inside the React and MapLibre bundles, never requested",
  },
  {
    path: /^dist\/site\/sources\.json$/,
    url: /^https:\/\/(?:atlas\.ripe\.net|ioda\.inetintel\.cc\.gatech\.edu|stat\.ripe\.net|sensor\.community|wspr\.live|energy-charts\.info|www\.ree\.es)$/,
    reason:
      "owner links of the witnesses, written by the build from docs/SOURCES.md and rendered as plain <a href> text links",
  },
  {
    path: /^dist\/site\/assets\/vendor-react-/,
    url: /^https:\/\/react\.dev\/errors\/$/,
    reason: "prefix of the React production error message, shown as text in the console only",
  },
  {
    path: /^dist\/site\/assets\/vendor-maplibre-[\w-]+\.js$/,
    url: /^https:\/\/(?:maplibre\.invalid\/|maplibre\.org\/|github\.com\/mapbox\/mapbox-gl-js\/issues\/2907|wiki\.openstreetmap\.org\/wiki\/This_map_requires_WebGL)$/,
    reason:
      "MapLibre internals: a placeholder base for URL parsing, the attribution link (a plain <a href>), and two help texts in comments and errors; none is requested",
  },
  {
    path: /^dist\/site\/assets\/maplibre-gl-worker-[\w-]+\.js$/,
    url: /^https:\/\/github\.com\/(?:maplibre\/maplibre-gl-js\/blob\/v[\d.]+\/LICENSE\.txt|mapbox\/mapbox-gl-js\/issues\/2907)$/,
    reason:
      "the map library's worker: its licence link in a comment and a help text in an error; neither is requested",
  },
  {
    path: /^dist\/site\/catalog\/[\w-]+\.json$/,
    url: /^https:\/\/[^\s"]+$/,
    reason:
      "replay bundles: the owner link of each series and the source of the Verified_Account (reference/onsets-verified.json), rendered as plain <a href> text links and never requested",
  },
  {
    path: /^src\/pages\/SourcesPage\.test\.tsx$/,
    url: /^https:\/\/example\.org\/[\w$.{}-]+$/,
    reason: "owner link of a fake witness, asserted as an <a href> only",
  },
];

const URL_PATTERN =
  /https?:\/\/[^\s"'`)<>\\]+|(?<=["'(=])\/\/[a-z0-9-]+\.[a-z0-9.-]+[^\s"'`)<>]*/gi;

/** Requirement 22.3. Foreign origins: no URL outside the allow-list. */
export function foreignUrlFindings(
  files: readonly SourceFile[],
  allow: readonly UrlAllow[] = URL_ALLOW_LIST,
): Finding[] {
  return files.flatMap((f) =>
    findAll(f, URL_PATTERN).filter(
      (hit) => !allow.some((a) => a.path.test(f.path) && a.url.test(hit.match)),
    ),
  );
}

const LITERAL_CALL = /\b(?:fetch|fetchImpl|doFetch)\(\s*["'`]([^"'`]*)["'`]/g;
const URL_CONSTANT = /\b\w*(?:URL|Url|url)\w*\s*(?::[^=]+)?=\s*["'`]([^"'`]*)["'`]/g;
const isSameOriginRelative = (url: string): boolean => !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url);

/** Requirement 22.2. In non-test code a fetch with a literal address, and every URL constant, is a relative address. */
export function fetchFindings(files: readonly SourceFile[]): Finding[] {
  return files
    .filter((f) => isCode(f.path) && inCode(f))
    .flatMap((f) => {
      const text = noComments(f);
      return [...text.matchAll(LITERAL_CALL), ...text.matchAll(URL_CONSTANT)]
        .filter((m) => !isSameOriginRelative(m[1] ?? ""))
        .map((m) => ({
          path: f.path,
          line: text.slice(0, m.index).split("\n").length,
          match: m[0],
        }));
    });
}

const HEX = /(?<![\w&%])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;

/**
 * Design token rule: a literal hex colour only in `styles/tokens.ts` and `styles/tokens.css`.
 * Test files are left out: `contrast.test.ts` types black, white and a token value as hand-computed inputs.
 */
export function hexColourFindings(files: readonly SourceFile[]): Finding[] {
  return files
    .filter(
      (f) =>
        (isCode(f.path) || isCss(f.path)) &&
        inCode(f) &&
        !/^src\/styles\/tokens\.(?:ts|css)$/.test(f.path),
    )
    .flatMap((f) => findAll(f, HEX, noComments(f)));
}

const FORBIDDEN_STYLE =
  /gradient|\bglow\b|box-shadow|text-shadow|drop-shadow|backdrop-filter|\banimation(?:-[a-z]+)?\s*:/gi;

/** The one place a gradient is allowed: the dark fade over the hero image keeps its text readable. */
export const GRADIENT_FILE = "src/styles/hero.css";
const FORBIDDEN_NO_GRADIENT = new RegExp(FORBIDDEN_STYLE.source.replace("gradient|", ""), "gi");

/** The design steering: no gradients (but the hero fade), no glow, no glass, no animation property. */
export function effectFindings(files: readonly SourceFile[]): Finding[] {
  return files
    .filter((f) => (isCode(f.path) || isCss(f.path)) && inCode(f))
    .flatMap((f) =>
      findAll(f, f.path === GRADIENT_FILE ? FORBIDDEN_NO_GRADIENT : FORBIDDEN_STYLE, noComments(f)),
    );
}

const ALLOWED_PACKAGES =
  /^(?:react|react-dom|maplibre-gl|topojson-client|world-atlas|@flatline\/(?:engine|catalog-types|adapters|compact|radio)(?:\/desk)?|@fontsource\/(?:ibm-plex-(?:sans|mono)|barlow-condensed)|vitest|fast-check|@testing-library\/[\w-]+|node:[a-z]+)(?:\/.*)?$/;
// An import statement starts its line; `} from "x"` ends a multi-line one; `import("x")` is dynamic.
const IMPORT_SPECIFIER =
  /^[ \t]*import\s+(?:[^"'\n=]*?\bfrom\s*)?["'][^"'\n]+["']|^[ \t]*export\s[^"'\n=]*?\bfrom\s*["'][^"'\n]+["']|^[ \t]*\}\s*from\s*["'][^"'\n]+["']|\bimport\(\s*["'][^"'\n]+["']/gm;

/** No chart library: a bare import must name a package of the dependency plan. */
export function importFindings(files: readonly SourceFile[]): Finding[] {
  return files
    .filter((f) => isCode(f.path))
    .flatMap((f) => findAll(f, IMPORT_SPECIFIER, noComments(f)))
    .filter((hit) => {
      const spec = /["']([^"']+)["']\s*$/.exec(hit.match)?.[1] ?? "";
      return !spec.startsWith(".") && !ALLOWED_PACKAGES.test(spec);
    });
}

const SERVICE_HOSTS =
  /document\.cookie\s*=|fonts\.(?:googleapis|gstatic)\.com|use\.typekit\.net|fonts\.bunny\.net|google-analytics|googletagmanager|plausible\.io|segment\.com|hotjar|sentry\.io|<link[^>]+rel=["']?(?:preconnect|stylesheet)|@import\s/gi;

/** No cookie write, no analytics or font-service host, no remote stylesheet or import. */
export function serviceFindings(files: readonly SourceFile[]): Finding[] {
  return files.flatMap((f) => findAll(f, SERVICE_HOSTS, noComments(f)));
}

/** No emoji code point anywhere in the app. */
export function emojiFindings(files: readonly SourceFile[]): Finding[] {
  return files.flatMap((f) => findAll(f, /\p{Extended_Pictographic}/u));
}
