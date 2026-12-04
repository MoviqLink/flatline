import type { ReactElement } from "react";
import "./night-observatory.css";

/** The palette of the night pictures: brightness, then the red, green and blue shown for it. */
const STOPS: readonly (readonly [number, number, number, number])[] = [
  [0, 4, 11, 24],
  [13, 8, 21, 43],
  [31, 16, 38, 74],
  [50, 33, 70, 115],
  [72, 96, 100, 119],
  [94, 164, 91, 37],
  [132, 233, 145, 54],
  [185, 255, 203, 108],
  [232, 255, 240, 188],
  [255, 255, 251, 237],
];

function table(channel: 1 | 2 | 3): string {
  const values: string[] = [];
  for (let level = 0; level <= 255; level += 5) {
    let value = 0;
    for (let i = 1; i < STOPS.length; i += 1) {
      const low = STOPS[i - 1];
      const high = STOPS[i];
      if (!low || !high || level < low[0] || level > high[0]) continue;
      const share = (level - low[0]) / (high[0] - low[0]);
      value = low[channel] + (high[channel] - low[channel]) * share;
      break;
    }
    values.push((value / 255).toFixed(3));
  }
  return values.join(" ");
}

const RED = table(1);
const GREEN = table(2);
const BLUE = table(3);

/** A night picture with its brightness shown on a fixed palette. The picture itself is not changed. */
export function NightImage(props: {
  readonly src: string;
  readonly alt: string;
  readonly onError: () => void;
}): ReactElement {
  return (
    <>
      <svg className="night-ramp" aria-hidden="true" focusable="false">
        <filter id="night-ramp" colorInterpolationFilters="sRGB">
          <feComponentTransfer>
            <feFuncR type="table" tableValues={RED} />
            <feFuncG type="table" tableValues={GREEN} />
            <feFuncB type="table" tableValues={BLUE} />
          </feComponentTransfer>
        </filter>
      </svg>
      <img src={props.src} alt={props.alt} onError={props.onError} />
    </>
  );
}
