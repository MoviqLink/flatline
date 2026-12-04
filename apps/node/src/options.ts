/**
 * Command line options of the node. Anything wrong is one refusal and the caller exits with 2.
 * The refusal never echoes a value, so a typed address or a URL with a token is not copied.
 */
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { nutJournalPath } from "./nut-journal.ts";
import { chooseSource } from "./power-reader.ts";
import type { PowerSource } from "./power-reader.ts";
import { parseZone } from "./zone.ts";

export const USAGE =
  "usage: main.ts (--power-file <path> | --power-command <command> | --power-stdin | --power-nut <name>) --zone <CC[-cell]> --deliver <url> [--id-file <path>] [--queue-file <path>] [--nut-status-file <path>], or main.ts --power-nut <name> --nut-status-file <path>";

export const DEFAULT_ID_FILE = "flatline-node-id";
export const DEFAULT_QUEUE_FILE = "flatline-node-queue.ndjson";

export interface ReportingConfig {
  readonly zone: string;
  readonly deliverUrl: string;
  readonly idFile: string;
  readonly queueFile: string;
}

export interface NodeConfig {
  readonly source: PowerSource;
  readonly reporting: ReportingConfig | null;
  readonly nutStatusFile: string | undefined;
}

export type ParsedOptions =
  { readonly ok: true; readonly config: NodeConfig } | { readonly ok: false };

function isHttpUrl(text: string): boolean {
  try {
    const { protocol } = new URL(text);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

export function parseOptions(argv: readonly string[]): ParsedOptions {
  try {
    const { values } = parseArgs({
      args: [...argv],
      options: {
        "power-file": { type: "string" },
        "power-command": { type: "string" },
        "power-stdin": { type: "boolean" },
        "power-nut": { type: "string" },
        "nut-status-file": { type: "string" },
        zone: { type: "string" },
        deliver: { type: "string" },
        "id-file": { type: "string" },
        "queue-file": { type: "string" },
      },
      allowPositionals: false,
    });
    const chosen = chooseSource({
      powerFile: values["power-file"],
      powerCommand: values["power-command"],
      powerStdin: values["power-stdin"],
      powerNut: values["power-nut"],
    });
    if (!chosen.ok) return { ok: false };
    const nutStatusFile = values["nut-status-file"];
    if (
      nutStatusFile !== undefined &&
      (chosen.source.kind !== "nut" || nutStatusFile.trim() === "")
    ) {
      return { ok: false };
    }
    const deliverUrl = values.deliver;
    if (
      nutStatusFile !== undefined &&
      [deliverUrl, values.zone, values["id-file"], values["queue-file"]].every(
        (v) => v === undefined,
      )
    ) {
      return { ok: true, config: { source: chosen.source, reporting: null, nutStatusFile } };
    }
    const zone = parseZone(values.zone ?? "");
    if (!zone.ok || deliverUrl === undefined || !isHttpUrl(deliverUrl)) return { ok: false };
    const idFile = values["id-file"] ?? DEFAULT_ID_FILE;
    const queueFile = values["queue-file"] ?? DEFAULT_QUEUE_FILE;
    if (nutStatusFile !== undefined) {
      const outputs = new Set([resolve(nutStatusFile), resolve(nutJournalPath(nutStatusFile))]);
      if ([idFile, queueFile].some((path) => outputs.has(resolve(path)))) return { ok: false };
    }
    return {
      ok: true,
      config: {
        source: chosen.source,
        reporting: { zone: zone.zone, deliverUrl, idFile, queueFile },
        nutStatusFile,
      },
    };
  } catch {
    return { ok: false };
  }
}
