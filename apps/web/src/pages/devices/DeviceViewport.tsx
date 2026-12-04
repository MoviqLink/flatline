import { lazy, Suspense, useState, type ComponentProps, type ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { TerritoryPlot } from "./TerritoryPlot.js";
import { TerritoryCamera } from "./TerritoryControls.js";
import { DeviceCard } from "./DeviceCard.js";
import type { CameraSeed } from "./atlas-camera.js";
import "./device-viewport.css";
import "./device-card.css";

const Atlas = lazy(() => import("./CountryAtlas.js"));
export function DeviceViewport(
  props: ComponentProps<typeof TerritoryPlot> & {
    entryCamera?: CameraSeed | undefined;
    showAreas: boolean;
    canFitAll: boolean;
    at: number | null;
    until: number | null;
    liveReading?: boolean;
    initialMesh?: boolean;
  },
): ReactElement {
  const { language } = useLanguage();
  const es = language === "es";
  const [failed, setFailed] = useState(false);
  const [mesh, setMesh] = useState(props.initialMesh ?? false);
  const [open, setOpen] = useState(false);
  const fallback =
    failed ||
    props.showAreas ||
    (props.liveReading && !props.feature) ||
    typeof WebGL2RenderingContext === "undefined";
  const select = (id: string) => {
    props.onSelect(id);
    setOpen(true);
  };
  const index = props.nodes.findIndex((n) => n.id === props.selectedNode);
  const node = props.nodes[index];
  return (
    <div className="device-viewport">
      {fallback ? (
        <>
          <TerritoryPlot {...props} onSelect={select} />
          <TerritoryCamera {...props.navigation} canFitAll={props.canFitAll} />
        </>
      ) : (
        <>
          <Suspense fallback={<div className="atlas-canvas" />}>
            <Atlas
              zone={props.zone}
              feature={props.feature}
              nodes={props.nodes}
              statuses={props.statuses}
              dropped={props.dropping}
              selected={open ? props.selectedNode : null}
              entryCamera={props.entryCamera}
              mesh={mesh}
              flatStart={props.initialMesh ?? false}
              showDevices={props.liveReading ?? false}
              onFailure={() => setFailed(true)}
              onSelect={select}
            />
          </Suspense>
          <button
            className="mesh-toggle"
            type="button"
            aria-pressed={mesh}
            onClick={() => setMesh((value) => !value)}
          >
            {es ? "Modo interconectado" : "Interconnected mode"}
          </button>
        </>
      )}

      {open && node && (
        <DeviceCard
          zone={props.zone}
          node={node}
          status={props.statuses[index] ?? "unknown"}
          at={props.at}
          until={props.until}
          liveReading={props.liveReading ?? false}
          close={() => setOpen(false)}
        />
      )}
    </div>
  );
}
