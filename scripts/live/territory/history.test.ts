import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { NOW } from "../testkit.ts";
import { makeTerritory, mergeHistory } from "./dataset.ts";
import { readMetar } from "./recent.ts";

it("merges repeated station observations and keeps the inventory cutoff independent", () => {
  const station = { icaoId: "LFPG", lat: 49, lon: 2.55, temp: 12 };
  const reports = [NOW - 3600, NOW - 1800, NOW + 60].map((obsTime) => ({ ...station, obsTime }));
  const entries = readMetar(reports, NOW);
  expect(mergeHistory([...entries, ...entries])).toEqual(entries);
  const territory = makeTerritory(entries, ["DE", "FR"], NOW);
  expect(territory.index).toMatchObject({ cutoffAt: NOW });
  expect(territory.index.countries.map(({ stationCount }) => stationCount)).toEqual([0, 1]);
  expect(territory.details[1]?.nodes[0]).toMatchObject({
    id: "LFPG",
    lastObservedAt: NOW - 1800,
    status: "unknown",
    cadenceSeconds: null,
  });
});

it("imports late Atlas windows once and retains both directions at their original second", () => {
  const temp = mkdtempSync(join(tmpdir(), "flatline-watch-"));
  try {
    const destination = join(temp, "out");
    const inbox = join(temp, "ready");
    mkdirSync(inbox);
    const atlasScript = fileURLToPath(new URL("./capture-atlas-events.ts", import.meta.url));
    const watchScript = fileURLToPath(new URL("./watch-local.ts", import.meta.url));
    const catalogue = join(inbox, "catalogue.json");
    writeFileSync(
      catalogue,
      JSON.stringify({
        objects: [
          {
            id: 7001,
            day: "20250428",
            latitude: 40.41,
            longitude: -3.7,
            country_code: "ES",
            is_public: true,
            status_name: "Connected",
          },
        ],
      }),
    );
    const second = Date.parse("2025-04-28T10:42:19Z") / 1000;
    const archive = (
      event: "connect" | "disconnect",
      from: string,
      until: string,
      batch: string,
    ) => {
      const file = `${event}.json`;
      const redacted = execFileSync(
        process.execPath,
        [atlasScript, destination, catalogue, from, until],
        { input: JSON.stringify([{ prb_id: 7001, timestamp: second, event, msm_id: 7000 }]) },
      );
      writeFileSync(join(inbox, file), redacted);
      writeFileSync(
        join(inbox, batch),
        JSON.stringify([{ kind: "ripe-events", file, probes: "catalogue.json" }]),
      );
    };
    const watch = () =>
      execFileSync(process.execPath, [watchScript, destination, inbox, "--once"], {
        encoding: "utf8",
      });
    archive("connect", "2025-04-28T08:30:00Z", "2025-04-28T11:00:00Z", "2026-12-03T22-30-00Z.json");
    expect(watch()).toContain("2026-12-03T22:30:00Z");
    archive(
      "disconnect",
      "2025-04-28T10:00:00Z",
      "2025-04-28T10:55:00Z",
      "2025-04-28T11-00-00Z.json",
    );
    expect(watch()).toContain("2026-12-03T22:30:00Z");
    const historyPath = join(destination, "history.json");
    const saved = readFileSync(historyPath, "utf8");
    const events = JSON.parse(saved);
    expect(events).toHaveLength(1);
    expect(events[0].id).toMatch(/^atlas:[a-f0-9]{24}$/);
    expect(events[0].observation).toMatchObject({
      observedAt: second,
      metrics: { connectionEvents: 1, disconnectionEvents: 1 },
      archiveWindows: [
        {
          startAt: Date.parse("2025-04-28T08:30:00Z") / 1000,
          endAt: Date.parse("2025-04-28T11:00:00Z") / 1000,
        },
        {
          startAt: Date.parse("2025-04-28T10:00:00Z") / 1000,
          endAt: Date.parse("2025-04-28T10:55:00Z") / 1000,
        },
      ],
    });
    expect(events[0].observation.status).toBeUndefined();
    expect(events[0].observation.metrics.atlasConnected).toBeUndefined();
    expect(watch()).toBe("");
    expect(readFileSync(historyPath, "utf8")).toBe(saved);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
