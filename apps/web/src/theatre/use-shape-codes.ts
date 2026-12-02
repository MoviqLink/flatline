import { useEffect, useState } from "react";
import { fetchCountries, shapeCodesOf, type FetchLike } from "../map/countries.js";

/**
 * The zone codes the country shapes file holds, or null while that is unknown (not loaded yet, or
 * the file could not be read). Null makes no claim: no zone is then reported as missing a shape.
 * Imports no maplibre, so the Rail and the panel never wait for the map chunk.
 */
export function useShapeCodes(fetchImpl: FetchLike): ReadonlySet<string> | null {
  const [codes, setCodes] = useState<ReadonlySet<string> | null>(null);
  useEffect(() => {
    let live = true;
    fetchCountries(fetchImpl).then(
      (countries) => {
        if (live) setCodes(shapeCodesOf(countries));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
    // The shapes are a static file: read once per mount.
  }, []);
  return codes;
}
