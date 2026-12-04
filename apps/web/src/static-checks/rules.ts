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

export { foreignUrlFindings } from "./url-findings";

const noComments = (f: SourceFile): string => stripComments(f.text, !isCss(f.path));
const inCode = (f: SourceFile): boolean => !isTestFile(f.path);

/** Requirement 21.6. Test files may say "infinite" about numbers; no non-test file may say it at all. */
export function motionFindings(files: readonly SourceFile[]): Finding[] {
  return files.flatMap((f) => [
    ...(inCode(f) ? findAll(f, /\binfinite\b/i) : []),
    ...findAll(f, /\bsetInterval\s*\(/, noComments(f)),
  ]);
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
