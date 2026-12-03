import type { ReactElement } from "react";
import type { StateFile } from "@flatline/catalog-types";
import {
  FAMILY_LIVE,
  FAMILY_NOTES,
  FAMILY_REPLAY_HREF,
  FAMILY_REPLAY_LINK,
  FAMILY_REPLAY_NOTE,
  FAMILY_REPLAY_ONLY,
  familyName,
} from "../../copy/families.js";
import { Words } from "../../copy/word-rule.js";
import { Link } from "../../router/Router.js";
import { Section } from "../../ui/Section.js";

/** The three kinds of devices, each with what it is and whether the live reading has it. */
export function FamilyNotes(props: { readonly state: StateFile }): ReactElement {
  return (
    <Section
      title="Three kinds of devices"
      level={2}
      lede="What Flatline can listen to, and what the live reading has today."
    >
      <ul className="rows family-notes">
        {FAMILY_NOTES.map((n) => {
          const live = (props.state.devices[n.id]?.worldwide ?? null) !== null;
          return (
            <li key={n.id} data-family={n.id} data-live={live}>
              <span className="zone-name">{familyName(n.id)}</span>
              <span className="chip" data-level={live ? undefined : "no_reading"}>
                {live ? FAMILY_LIVE : FAMILY_REPLAY_ONLY}
              </span>
              <span className="small">
                {n.what}
                {!live && (
                  <>
                    {" "}
                    {FAMILY_REPLAY_NOTE}{" "}
                    <Link href={FAMILY_REPLAY_HREF}>
                      <Words text={FAMILY_REPLAY_LINK} />
                    </Link>
                    .
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
