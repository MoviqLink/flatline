import type { ReactElement } from "react";

/** The bundle's credit lines exactly as given. Text only, no logo. */
export function CreditLines(props: { readonly lines: readonly string[] }): ReactElement {
  return (
    <footer data-panel="credit-lines">
      <ul>
        {props.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </footer>
  );
}
