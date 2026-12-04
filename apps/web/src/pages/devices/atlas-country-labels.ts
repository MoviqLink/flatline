import type { Language } from "../../i18n/translate.js";
import { zoneName } from "../../copy/zone-name.js";
import { anchorOf, mainBoxOf, type CountryCollection } from "../../map/countries.js";
import type { AtlasCollection } from "./atlas-collection.js";
export function countryLabels(shapes: CountryCollection, language: Language): AtlasCollection {
  return {
    type: "FeatureCollection",
    features: shapes.features.flatMap((f) => {
      const point = anchorOf(f),
        box = mainBoxOf(f);
      if (!point || !box) return [];
      const size = (box.e - box.w) * (box.n - box.s);
      return [
        {
          type: "Feature",
          properties: {
            label: zoneName(f.properties.iso2, language, f.properties.name),
            priority: -size,
          },
          geometry: { type: "Point", coordinates: [point.lng, point.lat] },
        },
      ];
    }),
  };
}
