import { Component, lazy, Suspense, type ReactElement, type ReactNode } from "react";
import { Words } from "../copy/word-rule.js";
import { MAP_UNAVAILABLE } from "../copy/copy.js";
import type { PublicAirport } from "./public-airports.js";
import type { LiveMapProps } from "./live-zones.js";

// The only import of the map chunk. Rail, nav and text never import maplibre-gl.
const LazyMap = lazy(() => import("./Map.js"));

class MapBoundary extends Component<
  { readonly children: ReactNode },
  { readonly failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    if (this.state.failed)
      return (
        <p className="map-unavailable">
          <Words text={MAP_UNAVAILABLE} />
        </p>
      );
    return this.props.children;
  }
}

/** Lazy map with its own error boundary. The page around it renders without waiting for it. */
export function MapSlot(props: {
  readonly live?: LiveMapProps;
  readonly replayHeat?: boolean;
  readonly publicSites?: readonly PublicAirport[];
}): ReactElement {
  return (
    <div className="map-slot">
      <MapBoundary>
        <Suspense fallback={null}>
          <LazyMap {...props} />
        </Suspense>
      </MapBoundary>
    </div>
  );
}
