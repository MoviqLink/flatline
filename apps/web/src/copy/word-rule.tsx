import type { ReactElement } from "react";

/** Verbatim markers. Text inside these may hold the restricted words. */
export const VERBATIM_KIND_LABEL = "kind-label";
export const VERBATIM_QUOTE = "quote";
/** Fixed copy that names the subject of the site ("Blackout history"), never a claim about a zone. */
export const VERBATIM_TOPIC = "topic";

const FORBIDDEN = /blackout|power outage/gi;
const MARKER_SELECTOR = `[data-verbatim="${VERBATIM_KIND_LABEL}"], [data-verbatim="${VERBATIM_QUOTE}"], [data-verbatim="${VERBATIM_TOPIC}"]`;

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

const TOPIC_WORDS = /(blackouts?|power outages?)/gi;

/**
 * Fixed copy that may name the subject of the site. The two restricted words are marked as topic
 * words. A claim about a zone never goes through here: it uses KindLabel, for an electrical kind.
 */
export function Words({ text }: { readonly text: string }): ReactElement {
  const parts = text.split(TOPIC_WORDS);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} data-verbatim={VERBATIM_TOPIC}>
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}
