/**
 * Canonical JSON and the FNV-1a hash of the settings (Requirement 25.10).
 *
 * Pure: no crypto, no clock, no file system. The hash is not a security device; it names the
 * settings a Scoreboard was made with, so a changed number is noticed.
 */

/**
 * Canonical JSON: object keys sorted by code point recursively, no whitespace, numbers written
 * with `String(n)`. A non-finite number and `undefined` object members follow `JSON.stringify`
 * (`null` and omitted).
 */
export function canonicalJson(value: unknown): string {
  if (value === null) return "null";
  switch (typeof value) {
    case "number":
      return Number.isFinite(value) ? String(value) : "null";
    case "string":
      return JSON.stringify(value);
    case "boolean":
      return value ? "true" : "false";
    case "object": {
      if (Array.isArray(value)) {
        return `[${value.map((item) => (item === undefined ? "null" : canonicalJson(item))).join(",")}]`;
      }
      const record = value as Readonly<Record<string, unknown>>;
      const members: string[] = [];
      for (const key of Object.keys(record).sort(compareCodePoints)) {
        const member = record[key];
        if (member === undefined || typeof member === "function") continue;
        members.push(`${JSON.stringify(key)}:${canonicalJson(member)}`);
      }
      return `{${members.join(",")}}`;
    }
    default:
      return "null";
  }
}

function compareCodePoints(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** FNV-1a 32-bit over the UTF-8 bytes of `text`, as 8 lowercase hex characters. */
export function fnv1a32(text: string): string {
  let hash = FNV_OFFSET_BASIS;
  for (const byte of utf8Bytes(text)) {
    hash ^= byte;
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function* utf8Bytes(text: string): Generator<number> {
  for (const character of text) {
    // `for of` yields whole code points; a lone surrogate is replaced like TextEncoder does.
    let code = character.codePointAt(0) ?? 0xfffd;
    if (code >= 0xd800 && code <= 0xdfff) code = 0xfffd;
    if (code < 0x80) {
      yield code;
    } else if (code < 0x800) {
      yield 0xc0 | (code >> 6);
      yield 0x80 | (code & 0x3f);
    } else if (code < 0x10000) {
      yield 0xe0 | (code >> 12);
      yield 0x80 | ((code >> 6) & 0x3f);
      yield 0x80 | (code & 0x3f);
    } else {
      yield 0xf0 | (code >> 18);
      yield 0x80 | ((code >> 12) & 0x3f);
      yield 0x80 | ((code >> 6) & 0x3f);
      yield 0x80 | (code & 0x3f);
    }
  }
}

/** The settings hash: FNV-1a of the canonical JSON of the whole settings file. */
export function hashSettings(settingsJson: unknown): string {
  return fnv1a32(canonicalJson(settingsJson));
}
