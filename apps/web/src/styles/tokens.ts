// Colour tokens of the `design` steering. With tokens.css, the only place hex values are typed.
export const TOKENS = {
  "--night": "#070A10",
  "--panel": "#0E131C",
  "--hairline": "#1E2633",
  "--ink": "#ECF0F4",
  "--ink-soft": "#8D98A8",
  "--light": "#FFB05C",
  "--watch": "#FFB05C",
  "--confirmed": "#FF5C3C",
  "--stale": "#5B6475",
  "--signal": "#7EB0C4",
  "--land": "#0E141E",
} as const;

export type TokenName = keyof typeof TOKENS;
