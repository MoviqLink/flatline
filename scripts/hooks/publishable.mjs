// Stop hook. Scans every file git would commit for things that must never be published.
// Exit 1 with the offending paths so the session continues and fixes them. Exit 0 when clean.
//
// What counts, and why (see .kiro/steering/data-truth.md and docs/SOURCES.md):
//   - IODA and RIPEstat payloads: no licence to redistribute. Stable markers are the field names
//     that docs/SOURCES.md gives for each payload, as JSON keys: a `"datasource"` value naming an
//     IODA signal, and the `"v4_prefixes_ris"` key of RIPEstat country-routing-stats.
//     Any file under fixtures/ioda/ or fixtures/ripestat/ other than README.md also counts.
//   - Absolute home paths, e-mail addresses other than noreply@...invalid, and key or token shapes.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { committableFiles, logEvent, readStdin, repoRoot, stateDir } from "./lib.mjs";

const MAX_BYTES = 5 * 1024 * 1024;

const RULES = [
  {
    name: "IODA payload",
    test: (text) => /"datasource"\s*:\s*"(ping-slash24|bgp|merit-nt|gtr|gtr-norm)"/.test(text),
  },
  { name: "RIPEstat payload", test: (text) => /"v4_prefixes_ris"\s*:/.test(text) },
  {
    name: "absolute home path",
    test: (text) =>
      /(?:\/Users\/|\/home\/)[A-Za-z0-9._-]+\/|[A-Za-z]:\\Users\\[A-Za-z0-9._-]+\\/.test(text),
  },
  { name: "e-mail address", test: hasForbiddenEmail },
  { name: "key or token", test: hasSecret },
];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const ALLOWED_EMAIL = /^noreply@(?:[A-Za-z0-9-]+\.)*invalid$/;

function hasForbiddenEmail(text) {
  for (const match of text.matchAll(EMAIL)) {
    if (!ALLOWED_EMAIL.test(match[0])) return true;
  }
  return false;
}

const SECRET_SHAPES = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{36,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{50,}\b/,
  /\bsk-[A-Za-z0-9_-]{20,}\b/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  /\b(?:api[_-]?key|secret|token|passw(?:or)?d|authorization)["']?\s*[:=]\s*["'][A-Za-z0-9+/_.=-]{20,}["']/i,
];

function hasSecret(text) {
  return SECRET_SHAPES.some((shape) => shape.test(text));
}

/** Text of a file, or undefined when it is binary or too large. Gzip is unpacked. */
function textOf(path, root) {
  const full = join(root, path);
  if (statSync(full).size > MAX_BYTES) return undefined;
  let buffer = readFileSync(full);
  if (path.endsWith(".gz")) {
    try {
      buffer = gunzipSync(buffer, { maxOutputLength: 4 * MAX_BYTES });
    } catch {
      return undefined;
    }
  }
  if (buffer.subarray(0, 8000).includes(0)) return undefined;
  return buffer.toString("utf8");
}

function pathFinding(path) {
  if (/^fixtures\/(ioda|ripestat)\//.test(path) && !/\/README\.md$/.test(path)) {
    return "non-redistributable source folder";
  }
  return undefined;
}

/**
 * Cache of files that were scanned and found clean, so that an unchanged file is not read again.
 * A file is identified by path, size, modification and change time, and the cache is tied to the
 * text of this script, so changing a rule discards it. Only clean results are stored: a file with
 * a finding is always scanned again. The cache lives in .cache/ (git-ignored) and is best effort.
 */
const SCRIPT_VERSION = createHash("sha256")
  .update(readFileSync(fileURLToPath(import.meta.url)))
  .digest("hex");

function cachePath() {
  return join(stateDir(), "publishable-clean.json");
}

function loadCache() {
  try {
    const data = JSON.parse(readFileSync(cachePath(), "utf8"));
    if (data.version === SCRIPT_VERSION && data.clean && typeof data.clean === "object") {
      return data.clean;
    }
  } catch {
    /* no cache yet, or unreadable */
  }
  return {};
}

function saveCache(clean) {
  try {
    mkdirSync(stateDir(), { recursive: true });
    writeFileSync(cachePath(), JSON.stringify({ version: SCRIPT_VERSION, clean }));
  } catch {
    /* ignore */
  }
}

function fileKey(path, root) {
  try {
    const s = statSync(join(root, path));
    return `${s.size}:${s.mtimeMs}:${s.ctimeMs}`;
  } catch {
    return undefined;
  }
}

/**
 * Returns [{ path, reasons }] for every file git would commit that breaks a rule.
 * With `clean` (a map of path to file key), files whose key is unchanged are skipped and the map
 * is updated in place with the files found clean.
 */
export function scan(root = repoRoot(), files = committableFiles(), clean = undefined) {
  const findings = [];
  const seen = new Set(files);
  for (const path of files) {
    const key = clean ? fileKey(path, root) : undefined;
    if (key !== undefined && clean[path] === key) continue;
    const reasons = [];
    const byPath = pathFinding(path);
    if (byPath) reasons.push(byPath);
    let text;
    try {
      text = textOf(path, root);
    } catch {
      continue;
    }
    if (text !== undefined) {
      for (const rule of RULES) if (rule.test(text)) reasons.push(rule.name);
    }
    if (reasons.length > 0) findings.push({ path, reasons });
    else if (clean && key !== undefined) clean[path] = key;
  }
  if (clean) for (const path of Object.keys(clean)) if (!seen.has(path)) delete clean[path];
  return findings;
}

async function main() {
  logEvent("publishable", await readStdin());
  const clean = loadCache();
  const findings = scan(repoRoot(), committableFiles(), clean);
  saveCache(clean);
  if (findings.length === 0) return;
  const lines = findings.map((f) => `  ${f.path}: ${f.reasons.join(", ")}`);
  process.stderr.write(
    `Not publishable. Remove or replace these before finishing (nothing is shown here beyond the path and the rule):\n${lines.join("\n")}\n`,
  );
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
