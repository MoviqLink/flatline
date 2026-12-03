// The one file with the plain-word explanations of the terms of the method.
export const GLOSSARY = {
  watch: "Watch: something is wrong; not yet confirmed.",
  confirmed: "Confirmed: independent witnesses agree.",
  darkShare: "Dark share: the fraction of devices that went silent.",
  blocks: "Independent blocks: groups of witnesses that share no cause of failure.",
} as const;

export type GlossaryTerm = keyof typeof GLOSSARY;
