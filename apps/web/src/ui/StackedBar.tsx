import type { ReactElement, ReactNode } from "react";
import type { TokenName } from "../styles/tokens.js";

export interface StackPart {
  readonly name: string;
  readonly share: number;
  readonly color: TokenName;
  readonly value: string;
  readonly origin?: ReactNode;
}

/** One composition. Its adjacent text legend gives the same order, names and values. */
export function StackedBar({
  parts,
  label,
}: {
  readonly parts: readonly StackPart[];
  readonly label: string;
}): ReactElement {
  return (
    <div role="group" aria-label={label}>
      <div className="stacked-bar" aria-hidden="true">
        {parts.map((p) => (
          <span
            key={p.name}
            style={{ width: `${100 * p.share}%`, backgroundColor: `var(${p.color})` }}
          />
        ))}
      </div>
      <ul className="mix-rows" aria-label={label}>
        {parts.map((p) => (
          <li key={p.name}>
            <span className="source-key">
              <i aria-hidden="true" style={{ backgroundColor: `var(${p.color})` }} />
              {p.name}
            </span>
            <span className="mono small">{p.value}</span>
            {p.origin}
          </li>
        ))}
      </ul>
    </div>
  );
}
