import archive from "../../data/history/records.json?raw";

// Reviewed against the saved event accounts and the operator reports cited below.
// Each entry keeps the source's scope and precision. Figures describe the event as a whole.
export type LocalText = readonly [english: string, spanish: string];
type AccountNote = readonly [text: LocalText, source: string];

interface Impact {
  readonly value: number;
  readonly unit: "people" | "customers" | "users" | "MW";
  readonly qualifier: "about" | "more than" | "at least" | "nearly" | "reported";
  readonly source: string;
}

export interface Restoration {
  readonly at: string;
  readonly what: LocalText;
  readonly source: string;
}

export interface EventAccount {
  readonly area: AccountNote;
  readonly cause?: AccountNote;
  readonly impact?: Impact;
  readonly generationLost?: Impact;
  readonly restoration?: readonly Restoration[];
}

export const eventAccounts = JSON.parse(archive) as Readonly<Record<string, EventAccount>>;
