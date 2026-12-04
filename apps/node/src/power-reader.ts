/**
 * Power_Reader: reads whether mains power is present from a file, a command, stdin or a local UPS.
 * Files, processes and stdin are reached only through PowerReaderIO, so tests use fakes.
 * A failure is `unknown`, never `absent`: an unreadable source is not evidence of an outage.
 */
import { isLocalUpsName, readNutStatus, type NutStatus } from "./nut-power.ts";

export type Reading = "present" | "absent" | "unknown";

export type PowerSource =
  | { readonly kind: "file"; readonly path: string }
  | { readonly kind: "command"; readonly command: string }
  | { readonly kind: "stdin" }
  | { readonly kind: "nut"; readonly name: string };

export interface PowerReaderIO {
  /** File content, or null when the file cannot be read. */
  readFile(path: string): string | null;
  /** Exit code, or null when the command could not start. */
  runCommand(command: string): number | null;
  /** The next stdin line, or null at end of input or when no line is there yet. */
  readLine(): string | null;
  /** One local UPS status variable. The raw value is used only for the current reading. */
  readNutStatus?: ((name: string) => string | null) | undefined;
}

export interface PowerOptions {
  readonly powerFile?: string | undefined;
  readonly powerCommand?: string | undefined;
  readonly powerStdin?: boolean | undefined;
  readonly powerNut?: string | undefined;
}

export type SourceChoice =
  | { readonly ok: true; readonly source: PowerSource }
  | {
      readonly ok: false;
      readonly reason: "no_power_source" | "several_power_sources" | "invalid_ups_name";
    };

/** Exactly one source is accepted. The caller exits with code 2 on a refusal. */
export function chooseSource(options: PowerOptions): SourceChoice {
  const sources: PowerSource[] = [];
  if (options.powerFile !== undefined) sources.push({ kind: "file", path: options.powerFile });
  if (options.powerCommand !== undefined) {
    sources.push({ kind: "command", command: options.powerCommand });
  }
  if (options.powerStdin === true) sources.push({ kind: "stdin" });
  if (options.powerNut !== undefined) {
    if (!isLocalUpsName(options.powerNut)) return { ok: false, reason: "invalid_ups_name" };
    sources.push({ kind: "nut", name: options.powerNut });
  }
  const [only] = sources;
  if (only === undefined) return { ok: false, reason: "no_power_source" };
  if (sources.length > 1) return { ok: false, reason: "several_power_sources" };
  return { ok: true, source: only };
}

function fromText(text: string | null): Reading {
  if (text === null) return "unknown";
  const trimmed = text.trim();
  if (trimmed === "1") return "present";
  if (trimmed === "0") return "absent";
  return "unknown";
}

/** Battery operation alone cannot establish that the mains input is absent. */
export function nutReading(status: NutStatus): Reading {
  return status.state === "utility" ? "present" : "unknown";
}

export function readPower(source: PowerSource, io: PowerReaderIO): Reading {
  try {
    switch (source.kind) {
      case "file":
        return fromText(io.readFile(source.path));
      case "command": {
        const code = io.runCommand(source.command);
        if (code === 0) return "present";
        if (code === 1) return "absent";
        return "unknown";
      }
      case "stdin":
        return fromText(io.readLine());
      case "nut":
        return nutReading(readNutStatus(io.readNutStatus, source.name));
    }
  } catch {
    return "unknown";
  }
}
