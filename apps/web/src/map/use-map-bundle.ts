import { useBundle, type BundleValue } from "../data/BundleContext.js";

/**
 * The bundle view state, or null on `/` where no bundle is loaded. useBundle always calls
 * useContext before it throws, so the hook order stays the same on both paths.
 */
export function useMapBundle(): BundleValue | null {
  try {
    return useBundle();
  } catch {
    return null;
  }
}
