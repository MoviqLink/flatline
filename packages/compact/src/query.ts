import { encodeLine } from "./encode-line.js";
import type { Size } from "./fields.js";
import { ZONE } from "./format.js";
import type { Lookup } from "./lookup.js";
import { normalise } from "./normalise.js";
import {
  helpLine,
  noAnswerLine,
  notUnderstoodLine,
  openLine,
  sendableCredit,
  unusableLine,
} from "./query-replies.js";

type Parsed =
  | { readonly kind: "help" }
  | { readonly kind: "open" }
  | { readonly kind: "bad" }
  | { readonly kind: "zone"; readonly zone: string; readonly what: "long" | "short" | "credits" };

function parse(text: string): Parsed {
  const norm = normalise(text);
  if (norm === null) return { kind: "bad" };
  if (norm === "HELP") return { kind: "help" };
  if (norm === "OPEN") return { kind: "open" };
  const [zone, extra, ...rest] = norm.split(" ");
  if (zone === undefined || rest.length > 0 || !ZONE.test(zone)) return { kind: "bad" };
  if (extra === undefined) return { kind: "zone", zone, what: "long" };
  if (extra === "SHORT") return { kind: "zone", zone, what: "short" };
  if (extra === "CREDITS") return { kind: "zone", zone, what: "credits" };
  return { kind: "bad" };
}

function answerZone(zone: string, what: "long" | "short" | "credits", lookup: Lookup): string[] {
  const found = lookup.resultFor(zone);
  if (found === null) return [noAnswerLine(zone)];
  if (what === "credits") {
    const credits = lookup.creditLinesFor(zone).map(sendableCredit);
    return credits.length > 0 ? credits : [`No credit lines for ${zone}.`];
  }
  const size: Size = what;
  const e = encodeLine(found.result, size, { origin: found.origin });
  return [e.ok ? e.line : unusableLine(zone)];
}

/**
 * Answer one typed query with one or more reply lines. Total: any string gives an answer and
 * nothing throws. A throwing or misbehaving Lookup gives the not-understood line, which states no
 * figure. Every line is printable ASCII within the long-line bound, or within the short-line
 * bound when it is a Short_Line.
 */
export function answerQuery(text: string, lookup: Lookup): readonly string[] {
  try {
    const p = parse(text);
    if (p.kind === "help") return [helpLine()];
    if (p.kind === "open") {
      const zones = lookup.openZones().filter((z) => typeof z === "string" && ZONE.test(z));
      return [openLine([...new Set(zones)])];
    }
    if (p.kind === "bad") return [notUnderstoodLine()];
    return answerZone(p.zone, p.what, lookup);
  } catch {
    return [notUnderstoodLine()];
  }
}
