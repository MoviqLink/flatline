// One place for the display name of a Zone. The rail and the panel both use it.
let names: Intl.DisplayNames | null | undefined;

function displayNames(): Intl.DisplayNames | null {
  if (names === undefined) {
    try {
      names = new Intl.DisplayNames("en", { type: "region" });
    } catch {
      names = null;
    }
  }
  return names;
}

/**
 * English country name for an ISO 3166-1 alpha-2 code. A region code (the source's own code,
 * for example "ES-CN") and any code the platform cannot name fall back to the code itself.
 */
export function zoneName(zone: string): string {
  if (!/^[A-Z]{2}$/.test(zone)) return zone;
  try {
    const name = displayNames()?.of(zone);
    return name === undefined || name === "" ? zone : name;
  } catch {
    return zone;
  }
}
