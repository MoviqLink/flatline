import type { ReactElement } from "react";
import { BundleProvider } from "../../data/BundleContext.js";
import { ZoneSheet } from "../../sheet/ZoneSheet.js";
import { Notice, Skeleton } from "../../ui/Notice.js";
import type { LiveBundleState } from "./useLiveBundle.js";

/** The sheet of one zone of the live reading. The evidence comes from the large live bundle. */
export function LiveSheet(props: {
  readonly zone: string;
  readonly line: string | null;
  readonly bundle: LiveBundleState;
}): ReactElement {
  const { bundle } = props;
  if (bundle.status === "idle" || bundle.status === "loading") return <Skeleton rows={4} />;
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
