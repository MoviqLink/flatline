import {
  readScoreboardFile,
  validateCatalogIndex,
  validateReplayBundle,
  type CatalogIndex,
  type ReplayBundle,
  type ScoreboardFile,
} from "@flatline/catalog-types";

/**
 * Why a load did not give a value.
 * - missing: the file is not there (HTTP 404). The "not built yet" state, not an error.
 * - invalid: the file arrived and failed to parse or to validate. `reason` names the field.
 * - unreachable: a network or server failure.
 */
export type LoadFailure = "missing" | "invalid" | "unreachable";

export type LoadResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly status: LoadFailure; readonly reason: string };

export type FetchLike = (url: string) => Promise<Response>;

// Same-origin, root-relative. Never a scheme or a host.
export const CATALOG_INDEX_URL = "/catalog/index.json";
export const SCOREBOARD_URL = "/validation/scoreboard.json";
export const bundleUrl = (file: string): string => `/catalog/${file}`;

const SAFE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.json$/;

const fail = (
  status: LoadFailure,
  reason: string,
): { ok: false; status: LoadFailure; reason: string } => ({
  ok: false,
  status,
  reason,
});

async function readJson(url: string, fetchImpl: FetchLike): Promise<LoadResult<unknown>> {
  let res: Response;
  try {
    res = await fetchImpl(url);
  } catch (e) {
    return fail("unreachable", e instanceof Error ? e.message : "network error");
  }
  if (res.status === 404) return fail("missing", `${url} not found`);
  if (!res.ok) return fail("unreachable", `${url} answered HTTP ${res.status}`);
  // A dev server may answer a missing file with the HTML shell. That is a missing file.
  const type = res.headers?.get("content-type") ?? "";
  if (type.includes("text/html")) return fail("missing", `${url} not found`);
  try {
    return { ok: true, value: (await res.json()) as unknown };
  } catch {
    return fail("invalid", `${url} is not valid JSON`);
  }
}

async function load<T>(
  url: string,
  fetchImpl: FetchLike,
  check: (input: unknown) => { ok: true; value: T } | { ok: false; path: string },
): Promise<LoadResult<T>> {
  try {
    const raw = await readJson(url, fetchImpl);
    if (!raw.ok) return raw;
    const checked = check(raw.value);
    return checked.ok
      ? { ok: true, value: checked.value }
      : fail("invalid", `${url}: invalid field ${checked.path === "" ? "(root)" : checked.path}`);
  } catch (e) {
    return fail("unreachable", e instanceof Error ? e.message : "unexpected error");
  }
}

export const loadCatalogIndex = (fetchImpl: FetchLike): Promise<LoadResult<CatalogIndex>> =>
  load(CATALOG_INDEX_URL, fetchImpl, validateCatalogIndex);

export function loadBundle(path: string, fetchImpl: FetchLike): Promise<LoadResult<ReplayBundle>> {
  if (!SAFE_FILE.test(path))
    return Promise.resolve(fail("invalid", `bundle path ${path} is not a plain file name`));
  return load(bundleUrl(path), fetchImpl, validateReplayBundle);
}

export const loadScoreboard = (fetchImpl: FetchLike): Promise<LoadResult<ScoreboardFile>> =>
  load(SCOREBOARD_URL, fetchImpl, readScoreboardFile);
