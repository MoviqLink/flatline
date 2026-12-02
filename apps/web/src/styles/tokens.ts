// Colour tokens of the `design` steering. With tokens.css, the only place hex values are typed.
export const TOKENS = {
  "--night": "#0B0E14",
  "--panel": "#121722",
  "--hairline": "#222A38",
  "--ink": "#E8EAF0",
  "--ink-soft": "#8D96A8",
  "--light": "#F2B84B",
  "--watch": "#F2B84B",
  "--confirmed": "#FF4D6D",
  "--stale": "#5B6475",
} as const;

export type TokenName = keyof typeof TOKENS;
