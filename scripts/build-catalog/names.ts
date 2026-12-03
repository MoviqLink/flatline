// Neutral event names: a place and a date (design.md, "Words"). The place is written here per
// event id; the date is the day of the assumed onset in the event own time zone.
const PLACES: Readonly<Record<string, string>> = {
  iberia: "Iberian Peninsula",
  chile: "Chile",
  ecuador: "Ecuador",
  balcanes: "Western Balkans",
  puertorico: "Puerto Rico",
  chequia: "Czechia",
  cuba: "Cuba",
  srilanka: "Sri Lanka",
  pakistan: "Pakistan",
  argentina: "Argentina",
  kenia: "Kenya",
  bangladesh: "Bangladesh",
  panama: "Panama",
};

export const FORBIDDEN_WORDS = /blackout|power outage/i;

export function eventName(id: string, onsetUtc: number, timeZone: string): string {
  const place = PLACES[id];
  if (place === undefined) throw new Error(`no place name for event ${id}`);
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(onsetUtc * 1000));
  return `${place}, ${date}`;
}

export const knownEventIds = (): string[] => Object.keys(PLACES);
