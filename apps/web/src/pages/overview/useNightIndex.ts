import { useEffect, useState } from "react";
import { useFetch } from "../../data/FetchContext.js";
import type { FetchLike } from "../../data/loaders.js";
import { loadNightImages, type NightImage } from "./satellite.js";

export function useNightIndex(reading?: string, provided?: FetchLike) {
  const context = useFetch();
  const fetchImpl = provided ?? context;
  const [images, setImages] = useState<Readonly<Record<string, NightImage>> | null>(null);
  useEffect(() => {
    let active = true;
    loadNightImages(fetchImpl).then((value) => {
      if (active) setImages(value);
    });
    return () => {
      active = false;
    };
  }, [fetchImpl, reading]);
  return images;
}
