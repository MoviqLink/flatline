import type { AddProtocolAction } from "maplibre-gl";

export const STREET_ZOOM = 14;
export const STREET_BOUNDS: [number, number, number, number] = [
  1.52508, 41.185917, 2.769441, 41.772925,
];
const SCHEME = "flatline-streets";
const ARCHIVE = "/basemap/streets/barcelona.json";
const TILE = /^flatline-streets:\/\/barcelona\/14\/(\d{1,5})\/(\d{1,5})$/;
export const STREET_URL = `${SCHEME}://barcelona/{z}/{x}/{y}`;
type TileArchive = Readonly<Record<string, string>>;
let installed = false;
let cached: Promise<TileArchive> | undefined;

function loadArchive(): Promise<TileArchive> {
  cached ??= fetch(ARCHIVE)
    .then(async (response) => {
      if (response.status === 404 || response.headers.get("content-type")?.includes("text/html"))
        return {};
      if (!response.ok) throw new Error("Local Barcelona street archive unavailable.");
      const data: unknown = await response.json();
      if (
        !data ||
        typeof data !== "object" ||
        !("schemaVersion" in data) ||
        data.schemaVersion !== 1 ||
        !("zoom" in data) ||
        data.zoom !== STREET_ZOOM ||
        !("tiles" in data) ||
        !data.tiles ||
        typeof data.tiles !== "object"
      )
        throw new Error("Invalid local Barcelona street archive.");
      return data.tiles as TileArchive;
    })
    .catch((failure: unknown) => {
      cached = undefined;
      throw failure;
    });
  return cached;
}

const readTile: AddProtocolAction = async ({ url }, controller) => {
  const match = TILE.exec(url);
  if (!match) return { data: new ArrayBuffer(0) };
  controller.signal.throwIfAborted();
  const tiles = await loadArchive();
  controller.signal.throwIfAborted();
  const data = tiles[`${match[1]}/${match[2]}`];
  if (typeof data !== "string") return { data: new ArrayBuffer(0) };
  return { data: Uint8Array.from(atob(data), (character) => character.charCodeAt(0)).buffer };
};

/** A tiny protocol lets the offline vector style defer reading the local archive until street zoom. */
export function registerAtlasStreets(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  void import("maplibre-gl").then(({ addProtocol }) => addProtocol(SCHEME, readTile));
}
