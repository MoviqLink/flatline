/** Public labels for the origins preserved in the underlying facts. */
const labels: Readonly<Record<string, string>> = {
  official: "Operator figure",
  measured: "Direct observation",
  inferred: "Calculated estimate",
  reference: "Independent record",
};
export const originWords = (kind: string): string => labels[kind] ?? kind;

/** Rounded model output must not turn a near-endpoint estimate into a certainty. */
export function percentReading(value: number): string {
  if (value > 0 && value < 0.005) return "<1 %";
  if (value < 1 && value >= 0.995) return ">99 %";
  return `${Math.round(value * 100)} %`;
}
