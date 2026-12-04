import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { utcStamp } from "../../ui/time.js";
import type { ConnectionFrame } from "./territory-intervals.js";

function dayOf(frame: ConnectionFrame): string {
  return utcStamp(frame.from).slice(0, 10);
}

function spanText(frame: ConnectionFrame): string {
  const from = utcStamp(frame.from);
  const to = utcStamp(frame.until);
  return dayOf(frame) === to.slice(0, 10)
    ? from.slice(11, 16) + " – " + to.slice(11)
    : from + " – " + to;
}

export function TerritoryInterval({
  frames,
  frame,
  onFrame,
}: {
  readonly frames: readonly ConnectionFrame[];
  readonly frame: ConnectionFrame;
  readonly onFrame: (frame: ConnectionFrame) => void;
}): ReactElement {
  const { t } = useLanguage();
  const day = dayOf(frame);
  const days = [...new Set(frames.map(dayOf))];
  const dayFrames = frames.filter((entry) => dayOf(entry) === day);
  return (
    <div className="territory-event-controls">
      <div className="territory-controls">
        {days.length > 1 ? (
          <label>
            {t("Archive day")}
            <select
              value={day}
              onChange={(event) => {
                const selected = frames.filter((item) => dayOf(item) === event.target.value).at(-1);
                if (selected) onFrame(selected);
              }}
            >
              {days.map((date) => (
                <option key={date} value={date}>
                  {date} UTC
                </option>
              ))}
            </select>
          </label>
        ) : (
          <time className="territory-mode-stamp" dateTime={day}>
            {day}
          </time>
        )}
        {dayFrames.length > 1 ? (
          <label>
            {t("Connection interval")}
            <select
              value={frame.from}
              onChange={(event) => {
                const selected = dayFrames.find((item) => item.from === Number(event.target.value));
                if (selected) onFrame(selected);
              }}
            >
              {dayFrames.map((item) => (
                <option key={item.from} value={item.from}>
                  {spanText(item)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="territory-mode-stamp">{spanText(frame)}</p>
        )}
      </div>
      <p className="territory-event-count">
        {t("{connected} connected · {disconnected} disconnected · {events} events", {
          connected: [...frame.states.values()].filter((status) => status === "reporting").length,
          disconnected: frame.dropped.size,
          events: frame.events,
        })}
      </p>
    </div>
  );
}
