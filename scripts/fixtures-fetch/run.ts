// Fixture fetcher for the non-redistributable witnesses (IODA and RIPEstat).
// Reads reference/events.json (read-only) and writes raw payloads under
// fixtures/ioda/ and fixtures/ripestat/ only. It needs no API key.
// `run` calls no global fetch: the caller passes `fetch` and `pause`.
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export interface FetchDeps {
  fetch: typeof globalThis.fetch;
  pause: (ms: number) => Promise<void>;
}

export interface FetchReport {
  downloaded: number;
  skipped: number;
  failed: number;
  failures: readonly { url: string; status: number | string }[];
}

export const IODA_HOST = "api.ioda.inetintel.cc.gatech.edu";
export const RIPESTAT_HOST = "stat.ripe.net";
export const PAUSE_MS = 2000;
export const SOURCEAPP = "flatline-observatory";

const HOUR = 3600;
const WEEK = 7 * 24 * HOUR;
const DEFAULT_ROOT = fileURLToPath(new URL("../../", import.meta.url));

interface EventEntry {
  id: string;
  assumedOnsetUtc: string;
  countries: string[];
}

interface Job {
  host: string;
  url: string;
  /** Path relative to the repository root, always under fixtures/ioda or fixtures/ripestat. */
  target: string;
}

function isEventEntry(x: unknown): x is EventEntry {
  if (typeof x !== "object" || x === null) return false;
  const e = x as Record<string, unknown>;
  return (
    typeof e["id"] === "string" &&
    /^[a-z0-9-]+$/.test(e["id"]) &&
    typeof e["assumedOnsetUtc"] === "string" &&
    Array.isArray(e["countries"]) &&
    e["countries"].every((c) => typeof c === "string" && /^[A-Z]{2}$/.test(c))
  );
}

/** `YYYY-MM-DDTHH:MM` in UTC, the RIPEstat time format. */
function ripestatTime(epochSeconds: number): string {
  return new Date(epochSeconds * 1000).toISOString().slice(0, 16);
}

export function buildJobs(events: readonly EventEntry[]): Job[] {
  const jobs: Job[] = [];
  for (const ev of events) {
    const onset = Date.parse(ev.assumedOnsetUtc) / 1000;
    if (!Number.isFinite(onset)) {
      throw new Error(`events.json: bad assumedOnsetUtc for ${ev.id}`);
    }
    const from = onset - 5 * HOUR;
    const until = onset + 3 * HOUR;
    for (const cc of ev.countries) {
      const ioda = (f: number, u: number, suffix: string): Job => ({
        host: IODA_HOST,
        url: `https://${IODA_HOST}/v2/signals/raw/country/${cc}?from=${f}&until=${u}`,
        target: `fixtures/ioda/${ev.id}/${cc}${suffix}.json`,
      });
      jobs.push(ioda(from, until, ""));
      for (const k of [1, 2, 3]) {
        jobs.push(ioda(from - k * WEEK, until - k * WEEK, `.minus${k}w`));
      }
      jobs.push({
        host: RIPESTAT_HOST,
        url:
          `https://${RIPESTAT_HOST}/data/country-routing-stats/data.json` +
          `?resource=${cc.toLowerCase()}&starttime=${ripestatTime(from)}` +
          `&endtime=${ripestatTime(until)}&resolution=5m&sourceapp=${SOURCEAPP}`,
        target: `fixtures/ripestat/${ev.id}/${cc}.json`,
      });
    }
  }
  return jobs;
}

function urlPath(url: string): string {
  const u = new URL(url);
  return u.pathname + u.search;
}

/**
 * Download every missing fixture. `root` is the repository root; it defaults
 * to the real one and is overridden in tests with a temporary directory.
 */
export async function run(deps: FetchDeps, root: string = DEFAULT_ROOT): Promise<FetchReport> {
  const raw: unknown = JSON.parse(await readFile(join(root, "reference", "events.json"), "utf8"));
  if (!Array.isArray(raw) || !raw.every(isEventEntry)) {
    throw new Error("reference/events.json has an unexpected shape");
  }
  const jobs = buildJobs(raw);

  let downloaded = 0;
  let skipped = 0;
  const failures: { url: string; status: number | string }[] = [];
  const sentToHost = new Set<string>();

  for (const job of jobs) {
    const path = join(root, job.target);

    if (await exists(path)) {
      skipped += 1;
      continue;
    }

    if (sentToHost.has(job.host)) await deps.pause(PAUSE_MS);
    sentToHost.add(job.host);

    let body: string;
    try {
      const res = await deps.fetch(job.url);
      if (res.status < 200 || res.status > 299) {
        failures.push({ url: urlPath(job.url), status: res.status });
        continue;
      }
      body = await res.text();
    } catch {
      failures.push({ url: urlPath(job.url), status: "network_error" });
      continue;
    }

    try {
      await mkdir(dirname(path), { recursive: true });
      // "wx" never overwrites a file that appeared after the existence check.
      await writeFile(path, body, { flag: "wx" });
      downloaded += 1;
    } catch {
      failures.push({ url: urlPath(job.url), status: "write_error" });
    }
  }

  return { downloaded, skipped, failed: failures.length, failures };
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw e;
  }
}

/** Process exit code for a finished run (Requirement 9.10). */
export function exitCodeFor(report: FetchReport): number {
  return report.failed > 0 ? 1 : 0;
}
