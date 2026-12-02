/**
 * Command line options of the node. Anything wrong is one refusal and the caller exits with 2.
 * The refusal never echoes a value, so a typed address or a URL with a token is not copied.
 */
import { parseArgs } from "node:util";
import { chooseSource } from "./power-reader.ts";
import type { PowerSource } from "./power-reader.ts";
import { parseZone } from "./zone.ts";

export const USAGE =
  "usage: main.ts (--power-file <path> | --power-command <command> | --power-stdin) --zone <CC[-cell]> --deliver <url> [--id-file <path>] [--queue-file <path>]";

export const DEFAULT_ID_FILE = "flatline-node-id";
export const DEFAULT_QUEUE_FILE = "flatline-node-queue.ndjson";

export interface NodeConfig {
  readonly source: PowerSource;
  readonly zone: string;
  readonly deliverUrl: string;
  readonly idFile: string;
  readonly queueFile: string;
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
    });
    if (!chosen.ok) return { ok: false };
    const zone = parseZone(values.zone ?? "");
    const deliverUrl = values.deliver;
    if (!zone.ok || deliverUrl === undefined || !isHttpUrl(deliverUrl)) return { ok: false };
    return {
      ok: true,
      config: {
        source: chosen.source,
        zone: zone.zone,
        deliverUrl,
        idFile: values["id-file"] ?? DEFAULT_ID_FILE,
        queueFile: values["queue-file"] ?? DEFAULT_QUEUE_FILE,
      },
    };
  } catch {
    return { ok: false };
  }
}
