import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { CameraSeed } from "./atlas-camera.js";

export interface AtlasNavigation {
  readonly toCountry: (country: string, seed?: CameraSeed) => void;
  readonly toWorld: (seed?: CameraSeed) => void;
}

export const AtlasNavigationContext = createContext<AtlasNavigation | null>(null);
export const useAtlasNavigation = (): AtlasNavigation | null => useContext(AtlasNavigationContext);

/** A country route starts framed on its country. The device directory starts on the globe. */
export function useAtlasSession(initialCountry?: string) {
  const [country, setCountry] = useState<{
    readonly code: string;
    readonly seed: CameraSeed | undefined;
  } | null>(() => (initialCountry ? { code: initialCountry, seed: undefined } : null));
  const [worldSeed, setWorldSeed] = useState<CameraSeed | undefined>();
  const toCountry = useCallback((code: string, seed?: CameraSeed) => {
    if (/^[A-Z]{2}$/.test(code)) setCountry({ code, seed });
  }, []);
  const toWorld = useCallback((seed?: CameraSeed) => {
    setWorldSeed(seed);
    setCountry(null);
  }, []);
  const navigation = useMemo<AtlasNavigation>(() => ({ toCountry, toWorld }), [toCountry, toWorld]);
  return { country, worldSeed, navigation };
}
