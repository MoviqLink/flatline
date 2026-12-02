/**
 * Shape of the generated `sources.json` (written by the build, task 27, from
 * docs/SOURCES.md). The page reads it with `readSourcesFile`, which never throws.
 */
export interface SourceInfo {
  readonly id: string;
  readonly name: string;
  readonly terms: string;
  readonly ownerUrl: string;
}

export interface SourcesFile {
  readonly witnesses: readonly SourceInfo[];
}

/** The part of a registry entry the page reads. */
export interface WitnessEntryView {
  readonly id: string;
  readonly creditLine?: string | undefined;
  readonly storable?: boolean | undefined;
}

const isText = (v: unknown): v is string => typeof v === "string";

export function readSourcesFile(input: unknown): SourcesFile | null {
  if (typeof input !== "object" || input === null) return null;
  const list = (input as { witnesses?: unknown }).witnesses;
  if (!Array.isArray(list)) return null;
  const witnesses: SourceInfo[] = [];
  for (const item of list as unknown[]) {
    if (typeof item !== "object" || item === null) continue;
    const r = item as Record<string, unknown>;
    const id = r["id"];
    if (!isText(id)) continue;
    const name = r["name"];
    const terms = r["terms"];
    const ownerUrl = r["ownerUrl"];
    witnesses.push({
      id,
      name: isText(name) ? name : "",
      terms: isText(terms) ? terms : "",
      ownerUrl: isText(ownerUrl) ? ownerUrl : "",
    });
  }
  return { witnesses };
}
