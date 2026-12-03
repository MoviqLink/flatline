// Playback: one setTimeout chain started by an effect, one Bin per PLAY_RATE_MS.
// No setInterval, no loop. It starts only when the user turns Play on, and turns itself off
// at the last Bin.
import { useCallback, useEffect, useState } from "react";
import { PLAY_RATE_MS } from "../settings.js";

export interface Playback {
  readonly playing: boolean;
  readonly toggle: () => void;
}

export function usePlayback(
  index: number,
  binCount: number,
  goTo: (index: number) => void,
  speed = 1,
): Playback {
  const [playing, setPlaying] = useState(false);
  const last = binCount - 1;
  useEffect(() => {
    if (!playing) return undefined;
    if (index >= last) {
      setPlaying(false);
      return undefined;
    }
    const timer = setTimeout(() => goTo(index + 1), PLAY_RATE_MS / speed);
    return () => clearTimeout(timer);
  }, [playing, index, last, goTo, speed]);
  const toggle = useCallback(() => {
    // Play at the last Bin stays there: it does not start and does not restart.
    setPlaying((on) => (on ? false : index < last));
  }, [index, last]);
  return { playing, toggle };
}
