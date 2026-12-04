import { useEffect, useState } from "react";
import { useFetch } from "../../data/FetchContext.js";
import { fetchCountries, type CountryCollection } from "../../map/countries.js";
import { fetchAtlasIndex, type AtlasIndex } from "./world-atlas-data.js";

export function useAtlasDirectory(fixedZone: string | undefined, archiveOnly: boolean) {
  const fetchImpl = useFetch();
  const [shapes, setShapes] = useState<CountryCollection | null>(null);
  const [index, setIndex] = useState<AtlasIndex | null>(null);
  useEffect(() => {
    let active = true;
    fetchCountries(fetchImpl).then(
      (value) => active && setShapes(value),
      () => {},
    );
    if (!archiveOnly) {
      fetchAtlasIndex(fetchImpl).then(
        (value) => active && setIndex(value),
        () => {},
      );
    }
    return () => {
      active = false;
    };
  }, [fetchImpl, fixedZone, archiveOnly]);
  return { shapes, index };
}
