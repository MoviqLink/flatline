import type { GeoJSONSource } from "maplibre-gl";
export type AtlasCollection = Extract<
  Awaited<ReturnType<GeoJSONSource["getData"]>>,
  { type: "FeatureCollection" }
>;
