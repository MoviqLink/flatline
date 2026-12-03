import type { ReactElement } from "react";
import { Bar } from "../../ui/Bar.js";

interface AblationRow {
  readonly pieceRemoved: string;
  readonly figures: Readonly<Record<string, unknown>>;
}

const isRow = (x: unknown): x is AblationRow =>
  typeof x === "object" &&
  x !== null &&
  typeof (x as AblationRow).pieceRemoved === "string" &&
  typeof (x as AblationRow).figures === "object" &&
  (x as AblationRow).figures !== null;

/** Events confirmed with each piece of the model removed, as a share of the events replayed. */
export function AblationBars(props: { readonly rows: readonly unknown[] }): ReactElement | null {
  const rows = props.rows.filter(isRow);
  const bars = rows.flatMap((r) => {
    const total = r.figures["eventsTotal"];
    const confirmed = r.figures["eventsDetectedAtConfirmed"];
    return typeof total === "number" && typeof confirmed === "number" && total > 0
      ? [{ piece: r.pieceRemoved, confirmed, total }]
      : [];
  });
  if (bars.length === 0) return null;
  return (
    <ul className="rows" aria-label="Ablation against the full detector">
      {bars.map((b) => (
        <li key={b.piece} className="zone-share">
          <span className="small">without {b.piece}</span>
          <Bar share={b.confirmed / b.total} label={`Confirmed without ${b.piece}`} />
          <span className="mono small">
            {b.confirmed} of {b.total} confirmed
          </span>
        </li>
      ))}
    </ul>
  );
}
