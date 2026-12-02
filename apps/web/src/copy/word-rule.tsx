import type { ReactElement } from "react";

/** Verbatim markers. Text inside these may hold the restricted words. */
export const VERBATIM_KIND_LABEL = "kind-label";
export const VERBATIM_QUOTE = "quote";

const FORBIDDEN = /blackout|power outage/gi;
const MARKER_SELECTOR = `[data-verbatim="${VERBATIM_KIND_LABEL}"], [data-verbatim="${VERBATIM_QUOTE}"]`;

/**
 * Every occurrence of "blackout" or "power outage" (any letter case) that is not
 * inside an element marked data-verbatim="kind-label" or data-verbatim="quote".
 * A string is treated as plain copy.
 */
export function findForbiddenWords(root: Element | string): string[] {
  if (typeof root === "string") return root.match(FORBIDDEN) ?? [];
  const found: string[] = [];
  const walk = (node: Node): void => {
    if (node.nodeType === 3) {
      const parent = node.parentElement;
      if (parent !== null && parent.closest(MARKER_SELECTOR) !== null) return;
      found.push(...((node.textContent ?? "").match(FORBIDDEN) ?? []));
      return;
    }
    node.childNodes.forEach(walk);
  };
  walk(root);
  return found;
}

/** Renders the engine's kind label exactly as given. */
export function KindLabel({ text }: { readonly text: string }): ReactElement {
  return <span data-verbatim={VERBATIM_KIND_LABEL}>{text}</span>;
}

/** Renders a quoted source exactly as given. */
export function Quote({ text }: { readonly text: string }): ReactElement {
  return <q data-verbatim={VERBATIM_QUOTE}>{text}</q>;
}
