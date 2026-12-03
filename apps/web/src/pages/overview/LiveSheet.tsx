import { useEffect, useRef, type ReactElement } from "react";
import { BundleProvider } from "../../data/BundleContext.js";
import { ZoneSheet } from "../../sheet/ZoneSheet.js";
import { Notice, Skeleton } from "../../ui/Notice.js";
import type { LiveBundleState } from "./useLiveBundle.js";

export const LOADING_EVIDENCE =
  "Loading the evidence: the last eight hours of every witness. It is a large file.";

/** The sheet of one zone of the live reading. The evidence comes from the large live bundle. */
function Body(props: {
  readonly zone: string;
  readonly line: string | null;
  readonly bundle: LiveBundleState;
}): ReactElement {
  const { bundle } = props;
  if (bundle.status === "idle" || bundle.status === "loading") {
    return (
      <>
        <p className="notice" role="status">
          {LOADING_EVIDENCE}
        </p>
        <Skeleton rows={4} />
      </>
    );
  }
  if (bundle.status === "failed") {
    return (
      <Notice>The evidence for this zone could not be read. The answer above is unchanged.</Notice>
    );
  }
  if (!bundle.bundle.zones.includes(props.zone)) {
    return <Notice>The live evidence has no series for this zone.</Notice>;
  }
  return (
    <BundleProvider key={props.zone} bundle={bundle.bundle} initialZone={props.zone}>
      <ZoneSheet line={props.line} />
    </BundleProvider>
  );
}

export function LiveSheet(props: {
  readonly zone: string;
  readonly line: string | null;
  readonly bundle: LiveBundleState;
}): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: "start" });
  }, [props.zone]);
  return (
    <div className="live-sheet" ref={ref}>
      <Body {...props} />
    </div>
  );
}
