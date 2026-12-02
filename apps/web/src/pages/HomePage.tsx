import type { ReactElement } from "react";
import { LIVE_FEED_NOT_CONNECTED, REPLAY_A_RECORDED_EVENT } from "../copy/copy.js";
import { MapSlot } from "../map/MapSlot.js";
import { Link } from "../router/Router.js";

export const NO_ZONE_DRAWN = "No zone is drawn because this build reads no live source.";

/** Live feed is not connected: every zone is bare land, and the page says why. */
export function HomePage(): ReactElement {
  return (
    <section className="home-page">
      <MapSlot />
      <h1>{LIVE_FEED_NOT_CONNECTED}</h1>
      <p>{NO_ZONE_DRAWN}</p>
      <p>
        <Link href="/replay">{REPLAY_A_RECORDED_EVENT}</Link>
      </p>
      <div className="time-bar" role="status">
        {LIVE_FEED_NOT_CONNECTED}
      </div>
    </section>
  );
}
