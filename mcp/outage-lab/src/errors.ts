import { isAbsolute, relative, sep } from "node:path";

export interface ToolError {
  isError: true;
  content: [{ type: "text"; text: string }];
}

function toolError(text: string): ToolError {
  return { isError: true, content: [{ type: "text", text }] };
}

function list(values: readonly string[]): string {
  return values.length === 0 ? "none" : values.join(", ");
}

/**
 * Returns a repository-relative path with forward slashes. A path outside the repository
 * is reduced to its last segment, so no absolute path ever reaches a message.
 */
export function toRepoRelative(path: string, repoRoot: string): string {
  const rel = isAbsolute(path) ? relative(repoRoot, path) : path;
  const parts = rel.split(sep);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    return parts[parts.length - 1] ?? "";
  }
  return parts.join("/");
}

export function invalidEventId(got: string, valid: readonly string[]): ToolError {
  return toolError(`Unknown event "${got}". Valid events: ${list(valid)}.`);
}

export function invalidWitnessId(got: string, valid: readonly string[]): ToolError {
  return toolError(`Unknown witness "${got}". Valid witnesses: ${list(valid)}.`);
}

export function invalidZone(got: string, valid: readonly string[]): ToolError {
  return toolError(`Unknown zone "${got}" for this event. Valid zones: ${list(valid)}.`);
}

export function invalidWeekOffset(got: unknown): ToolError {
  return toolError(`Invalid weekOffset ${JSON.stringify(got)}: must be an integer from 0 to 3.`);
}

export function invalidArgument(name: string, reason: string): ToolError {
  return toolError(`Invalid argument "${name}": ${reason}.`);
}

export function tooManyBins(requested: number): ToolError {
  return toolError(`Too many bins: limit is 96, ${String(requested)} requested.`);
}

/** `relativePath` must already be repository-relative; see `toRepoRelative`. */
export function corruptFixture(relativePath: string, reason: string): ToolError {
  return toolError(`Corrupt or unexpected file ${relativePath}: ${reason}.`);
}
