import type { ReactElement } from "react";

const PATHS = {
  overview: "m3 11 9-8 9 8 M5 10v10h5v-6h4v6h5V10",
  incidents: "M2 12h5l3-7 4 14 3-7h5",
  grid: "m14 2-9 12h6l-1 8 9-13h-6z",
  devices: "M4 4h6v5H4z M14 15h6v5h-6z M3 15h6v5H3z M7 9v3h10v3 M6 12v3",
  lite: "M6 3h8l4 4v14H6z M9 11h6 M9 15h6",
  monitor: "M3 4h18v13H3z M9 21h6 M12 17v4 M6 13l4-4 3 3 5-5",
  mesh: "M4 5h16v14H4z M4 12h16 M12 5v14 M7 8h1 M16 15h1",
  satellite: "M19 3a9 9 0 1 1-12 12 7 7 0 0 0 12-12z M4 3v4 M2 5h4",
  history: "M4 10a8 8 0 1 1 1 7 M4 4v6h6 M12 7v5l3 2",
  scoreboard: "M3 19h18 M5 15l4-5 4 2 6-7",
  radio: "M3 9a13 13 0 0 1 18 0 M6 12a9 9 0 0 1 12 0 M9 15a4.5 4.5 0 0 1 6 0 M12 18v1",
  agents: "m8 7-5 5 5 5 m8-10 5 5-5 5 m-3-13-2 16",
  sources: "M3 5q4-1 9 2 4-3 9-2v13q-4-1-9 2-5-3-9-2z M12 7v13",
} as const;

export function SectionIcon({ name }: { readonly name: keyof typeof PATHS }): ReactElement {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
