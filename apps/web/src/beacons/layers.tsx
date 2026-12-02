import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import type { FamilyId, ReplayBundle } from "@flatline/catalog-types";

/** Every Family the bundle mentions, in ascending order: beacon cells and counters, any Bin. */
export function bundleFamilies(bundle: ReplayBundle): readonly FamilyId[] {
  const found = new Set<FamilyId>();
  for (const cells of Object.values(bundle.beaconCells)) for (const c of cells) found.add(c.family);
  for (const perFamily of Object.values(bundle.familyCounts))
    for (const f of Object.keys(perFamily)) found.add(f);
  return [...found].sort();
}

export interface BeaconLayers {
  /** A Family that was never switched is off. */
  readonly visible: Readonly<Record<FamilyId, boolean>>;
  readonly setVisible: (family: FamilyId, on: boolean) => void;
}

const BeaconLayersContext = createContext<BeaconLayers | null>(null);

/**
 * One show/hide flag per Family. The map reads `visible` to set the layout visibility of its
 * `beacon-<familyId>` layers; the counters never read it.
 */
export function BeaconLayersProvider(props: {
  readonly initial?: Readonly<Record<FamilyId, boolean>>;
  readonly children: ReactNode;
}): ReactElement {
  const [visible, setAll] = useState<Readonly<Record<FamilyId, boolean>>>(props.initial ?? {});
  const setVisible = useCallback(
    (family: FamilyId, on: boolean) => setAll((v) => ({ ...v, [family]: on })),
    [],
  );
  const value = useMemo(() => ({ visible, setVisible }), [visible, setVisible]);
  return (
    <BeaconLayersContext.Provider value={value}>{props.children}</BeaconLayersContext.Provider>
  );
}

/** The switches when a provider is present, otherwise null. For callers that have a fallback. */
export function useOptionalBeaconLayers(): BeaconLayers | null {
  return useContext(BeaconLayersContext);
}

export function useBeaconLayers(): BeaconLayers {
  const value = useContext(BeaconLayersContext);
  if (value === null) throw new Error("useBeaconLayers must be used inside <BeaconLayersProvider>");
  return value;
}
