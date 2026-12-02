/**
 * Zone of a node: a country code, optionally followed by a hyphen and a short cell
 * identifier of about 100 km. Anything else (an address, coordinates, a name) is refused.
 * The grammar belongs to this app; it is not shared with any line format.
 * The reason never echoes the text, so a refused address is not copied into a log.
 */
import { NODE_SETTINGS } from "./settings.ts";

export type ZoneParse =
  | { readonly ok: true; readonly zone: string }
  | { readonly ok: false; readonly reason: "invalid_zone" };

const ZONE = new RegExp(
  `^[A-Z]{2}(-[A-Z0-9]{1,${String(NODE_SETTINGS.zoneCellMaxChars.value)}})?$`,
);

export function parseZone(text: string): ZoneParse {
  if (ZONE.test(text)) return { ok: true, zone: text };
  return { ok: false, reason: "invalid_zone" };
}
