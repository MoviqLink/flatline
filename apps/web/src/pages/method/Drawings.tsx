import type { ReactElement } from "react";

const common = {
  viewBox: "0 0 160 64",
  width: "160",
  height: "64",
  fill: "none",
  stroke: "var(--signal)",
  strokeWidth: 1.5,
  "aria-hidden": true,
  focusable: "false",
} as const;

/** Many small devices, most of them dark. */
export function SilentDevices(): ReactElement {
  return (
    <svg {...common}>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <rect
          key={i}
          x={8 + i * 19}
          y={20}
          width="12"
          height="24"
          strokeDasharray={i > 2 ? "3 2" : undefined}
        />
      ))}
    </svg>
  );
}

/** A demand curve that falls. */
export function GridNumbers(): ReactElement {
  return (
    <svg {...common}>
      <path d="M4 20 L50 18 L90 20 L110 48 L156 50" />
      <path d="M4 20 H156" strokeDasharray="4 3" />
    </svg>
  );
}

/** Two groups of witnesses that agree. */
export function Blocks(): ReactElement {
  return (
    <svg {...common}>
      <rect x="10" y="12" width="56" height="40" />
      <rect x="94" y="12" width="56" height="40" />
      <path d="M66 32 H94" stroke="var(--light)" />
    </svg>
  );
}

/** A fork: power or network. */
export function PowerOrNetwork(): ReactElement {
  return (
    <svg {...common}>
      <path d="M10 32 H60 L100 12 H150 M60 32 L100 52 H150" />
    </svg>
  );
}
