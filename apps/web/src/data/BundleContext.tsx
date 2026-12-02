import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import type { Bin, ReplayBundle, Zone } from "@flatline/catalog-types";
import { useReportSimulation } from "../shell/simulation.js";

export interface BundleValue {
  readonly bundle: ReplayBundle;
  readonly selectedBin: Bin;
  readonly selectedZone: Zone | null;
  readonly beaconLayersOn: boolean;
  readonly hindsightOn: boolean;
  readonly reducedMotion: boolean;
  readonly setSelectedZone: (zone: Zone | null) => void;
  readonly setSelectedBin: (bin: Bin) => void;
  readonly setBeaconLayer: (on: boolean) => void;
  readonly setHindsight: (on: boolean) => void;
}

const BundleContext = createContext<BundleValue | null>(null);

const readReducedMotion = (): boolean =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * One loaded bundle's view state. Mount it with a bundle that already passed the validator.
 * It reports the bundle kind to the shell so the Simulation_Label shows while a simulation is loaded.
 */
export function BundleProvider(props: {
  readonly bundle: ReplayBundle;
  readonly children: ReactNode;
}): ReactElement {
  const { bundle } = props;
  useReportSimulation(bundle.kind === "simulation");
  const [selectedBin, setSelectedBin] = useState<Bin>(bundle.bins[0] as Bin);
  const [selectedZone, setSelectedZone] = useState<Zone | null>(null);
  const [beaconLayersOn, setBeaconLayer] = useState(false);
  const [hindsightOn, setHindsight] = useState(false);
  const [reducedMotion] = useState(readReducedMotion);
  useEffect(() => {
    document.documentElement.setAttribute("data-reduced-motion", String(reducedMotion));
  }, [reducedMotion]);
  const selectBin = useCallback((bin: Bin) => setSelectedBin(bin), []);
  const value = useMemo<BundleValue>(
    () => ({
      bundle,
      selectedBin,
      selectedZone,
      beaconLayersOn,
      hindsightOn,
      reducedMotion,
      setSelectedZone,
      setSelectedBin: selectBin,
      setBeaconLayer,
      setHindsight,
    }),
    [bundle, selectedBin, selectedZone, beaconLayersOn, hindsightOn, reducedMotion, selectBin],
  );
  return <BundleContext.Provider value={value}>{props.children}</BundleContext.Provider>;
}

export function useBundle(): BundleValue {
  const value = useContext(BundleContext);
  if (value === null) throw new Error("useBundle must be used inside <BundleProvider>");
  return value;
}
